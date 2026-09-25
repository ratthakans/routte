-- Two changes to how words about a place are kept (decided 2026-09-25):
--
-- 1. A venue's story goes live the moment the venue saves it. It used to wait
--    in a review queue; now it is copied onto the place at once and the queue
--    becomes an after-the-fact check: admin sees every story published since
--    the last look, can edit the live text, or revert to what was there before
--    (kept on the submission in `previous`).
--
-- 2. poi_writeups keeps the place-level text the route engine writes —
--    description, highlights, activity — per place and language, so it is
--    written once and reused on every later Routte instead of re-generated.
--    Admin can edit it; an edited row is locked and the engine never
--    overwrites it. An engine row goes stale by itself when the local
--    knowledge it was written from (story, host, tips) changes: `basis` is a
--    fingerprint of that input, compared on every read.
--
--    Only places with local knowledge get a row. The engine is told to write
--    nothing descriptive about a place nobody local has spoken for, so there
--    is nothing to keep for those (rule: every descriptive word comes from a
--    local — see docs/ARCHITECTURE.md §1).
begin;

-- ── 1. Venue stories publish immediately ──────────────────────────────────
alter table public.poi_story_submissions
  add column if not exists previous jsonb,
  add column if not exists checked_at timestamptz,
  add column if not exists checked_by uuid;

create or replace function public.publish_poi_story_submission()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.pois%rowtype;
begin
  select * into p from public.pois where id = new.poi_id for update;
  if not found then return new; end if;

  -- What the place said before, so admin can put it back.
  new.previous := jsonb_build_object(
    'story', p.story, 'story_source', p.story_source,
    'host_name', p.host_name, 'host_role', p.host_role, 'since_year', p.since_year,
    'moods', p.moods, 'best_time', p.best_time, 'best_moment', p.best_moment,
    'good_for', p.good_for, 'order_this', p.order_this,
    'insider_tip', p.insider_tip, 'avoid_when', p.avoid_when,
    'story_updated_at', p.story_updated_at
  );

  update public.pois
     set story = coalesce(nullif(btrim(new.story), ''), story),
         story_source = 'merchant',
         host_name = coalesce(new.host_name, host_name),
         host_role = coalesce(new.host_role, host_role),
         since_year = coalesce(new.since_year, since_year),
         moods = case when cardinality(new.moods) > 0 then new.moods else moods end,
         best_time = case when cardinality(new.best_time) > 0 then new.best_time else best_time end,
         best_moment = coalesce(nullif(btrim(new.best_moment), ''), best_moment),
         good_for = case when cardinality(new.good_for) > 0 then new.good_for else good_for end,
         order_this = coalesce(nullif(btrim(new.order_this), ''), order_this),
         insider_tip = coalesce(nullif(btrim(new.insider_tip), ''), insider_tip),
         avoid_when = coalesce(nullif(btrim(new.avoid_when), ''), avoid_when),
         story_updated_at = now()
   where id = new.poi_id;

  new.status := 'approved';
  new.review_note := null;
  new.reviewed_at := now();
  return new;
end;
$$;

drop trigger if exists trg_publish_poi_story on public.poi_story_submissions;
create trigger trg_publish_poi_story
  before insert on public.poi_story_submissions
  for each row execute function public.publish_poi_story_submission();

-- Admin: "looked at it, it's fine".
create or replace function public.check_poi_story(p_submission_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'not_admin'; end if;
  update public.poi_story_submissions
     set checked_at = now(), checked_by = auth.uid()
   where id = p_submission_id;
end;
$$;

-- Admin: take a published story down and restore what the place said before.
-- Only the newest submission for a place can be reverted — reverting an older
-- one would silently undo everything published after it.
create or replace function public.revert_poi_story(p_submission_id uuid, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.poi_story_submissions%rowtype;
  v jsonb;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'not_admin'; end if;
  select * into s from public.poi_story_submissions where id = p_submission_id for update;
  if not found then raise exception 'not_found'; end if;
  if s.status <> 'approved' then raise exception 'not_published'; end if;
  if exists (select 1 from public.poi_story_submissions
              where poi_id = s.poi_id and status = 'approved' and created_at > s.created_at) then
    raise exception 'newer_story_exists';
  end if;
  v := coalesce(s.previous, '{}'::jsonb);
  update public.pois
     set story = v->>'story',
         story_source = v->>'story_source',
         host_name = v->>'host_name',
         host_role = v->>'host_role',
         since_year = nullif(v->>'since_year', '')::int,
         moods = coalesce(array(select jsonb_array_elements_text(coalesce(v->'moods', '[]'::jsonb))), '{}'),
         best_time = coalesce(array(select jsonb_array_elements_text(coalesce(v->'best_time', '[]'::jsonb))), '{}'),
         best_moment = v->>'best_moment',
         good_for = coalesce(array(select jsonb_array_elements_text(coalesce(v->'good_for', '[]'::jsonb))), '{}'),
         order_this = v->>'order_this',
         insider_tip = v->>'insider_tip',
         avoid_when = v->>'avoid_when',
         story_updated_at = now()
   where id = s.poi_id;
  update public.poi_story_submissions
     set status = 'rejected', review_note = coalesce(nullif(btrim(p_note), ''), 'reverted'),
         reviewed_by = auth.uid(), reviewed_at = now(), checked_at = now(), checked_by = auth.uid()
   where id = p_submission_id;
end;
$$;

revoke all on function public.publish_poi_story_submission() from public, anon, authenticated;
revoke all on function public.check_poi_story(uuid) from public, anon;
revoke all on function public.revert_poi_story(uuid, text) from public, anon;
grant execute on function public.check_poi_story(uuid) to authenticated;
grant execute on function public.revert_poi_story(uuid, text) to authenticated;

-- ── 2. Saved place text ────────────────────────────────────────────────────
create table if not exists public.poi_writeups (
  poi_id uuid not null references public.pois(id) on delete cascade,
  lang text not null check (lang in ('th', 'en')),
  description text,
  highlights text[] not null default '{}',
  activity text,
  source text not null default 'engine' check (source in ('engine', 'admin')),
  locked boolean not null default false,
  basis text,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  primary key (poi_id, lang)
);
alter table public.poi_writeups enable row level security;

-- Readable wherever the place itself is (the pois policy applies inside the
-- subquery, so sample venues stay behind can_see_demo()).
drop policy if exists "Writeups follow their place" on public.poi_writeups;
create policy "Writeups follow their place" on public.poi_writeups
  for select to anon, authenticated
  using (exists (select 1 from public.pois p where p.id = poi_id));

-- Admin writes. Scoped TO authenticated so anon SELECTs never evaluate
-- has_role (which anon may not execute).
drop policy if exists "Admins edit writeups" on public.poi_writeups;
create policy "Admins edit writeups" on public.poi_writeups
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'::public.app_role))
  with check (public.has_role(auth.uid(), 'admin'::public.app_role));

grant select on public.poi_writeups to anon, authenticated;
grant insert, update, delete on public.poi_writeups to authenticated;

commit;
