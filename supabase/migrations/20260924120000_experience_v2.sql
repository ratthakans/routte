-- Experience schema v2 — what Routte knows that a map doesn't.
--
-- v1 gave a place a story, a host, moods and pairings. v2 adds the layer a
-- curator brings back from standing there: the moment to come, what it is
-- good for, what to order, the insider tip, when to stay away, how loud it
-- is and what it costs. Plus where each place came from, so the First 300
-- can be seeded from OpenStreetMap (storable under ODbL, with attribution)
-- instead of copied from Google, whose terms allow storing only place_id.

-- ── 1. v2 layers on pois ───────────────────────────────────────────────────
alter table public.pois
  add column if not exists best_moment text,
  add column if not exists good_for text[] not null default '{}',
  add column if not exists order_this text,
  add column if not exists insider_tip text,
  add column if not exists avoid_when text,
  add column if not exists noise text,
  add column if not exists price_per_person int,
  add column if not exists name_th text,
  add column if not exists source text,
  add column if not exists source_ref text,
  add column if not exists source_data jsonb,
  add column if not exists curation_status text,
  add column if not exists curated_at timestamptz,
  add column if not exists curated_by uuid;

do $$ begin
  alter table public.pois add constraint pois_v2_lengths check (
    (best_moment is null or char_length(best_moment) <= 200) and
    (order_this is null or char_length(order_this) <= 200) and
    (insider_tip is null or char_length(insider_tip) <= 280) and
    (avoid_when is null or char_length(avoid_when) <= 200) and
    (price_per_person is null or price_per_person between 0 and 100000));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.pois add constraint pois_noise_check check (noise is null or noise in ('quiet', 'chatty', 'lively'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.pois add constraint pois_source_check check (source is null or source in ('osm', 'curator', 'merchant', 'google_import', 'manual'));
exception when duplicate_object then null; end $$;
-- candidate: seeded, not yet visited · ready: curated and live · passed: looked at, not for Routte
do $$ begin
  alter table public.pois add constraint pois_curation_status_check check (curation_status is null or curation_status in ('candidate', 'ready', 'passed'));
exception when duplicate_object then null; end $$;

create unique index if not exists idx_pois_source_ref on public.pois (source, source_ref) where source_ref is not null;
create index if not exists idx_pois_curation on public.pois (city, curation_status);

-- ── 2. Venues can offer the same layers (reviewed like the story) ─────────
alter table public.poi_story_submissions
  add column if not exists best_moment text,
  add column if not exists good_for text[] not null default '{}',
  add column if not exists order_this text,
  add column if not exists insider_tip text,
  add column if not exists avoid_when text;

create or replace function public.review_poi_story(
  p_submission_id uuid,
  p_approve boolean,
  p_note text default null,
  p_story text default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.poi_story_submissions%rowtype;
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'not_admin';
  end if;
  select * into s from public.poi_story_submissions where id = p_submission_id for update;
  if not found then raise exception 'not_found'; end if;
  if s.status <> 'pending' then raise exception 'already_reviewed'; end if;

  update public.poi_story_submissions
     set status = case when p_approve then 'approved' else 'rejected' end,
         review_note = p_note, reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_submission_id;

  if p_approve then
    update public.pois
       set story = coalesce(nullif(btrim(p_story), ''), s.story),
           story_source = 'merchant',
           host_name = coalesce(s.host_name, host_name),
           host_role = coalesce(s.host_role, host_role),
           since_year = coalesce(s.since_year, since_year),
           moods = case when cardinality(s.moods) > 0 then s.moods else moods end,
           best_time = case when cardinality(s.best_time) > 0 then s.best_time else best_time end,
           best_moment = coalesce(nullif(btrim(s.best_moment), ''), best_moment),
           good_for = case when cardinality(s.good_for) > 0 then s.good_for else good_for end,
           order_this = coalesce(nullif(btrim(s.order_this), ''), order_this),
           insider_tip = coalesce(nullif(btrim(s.insider_tip), ''), insider_tip),
           avoid_when = coalesce(nullif(btrim(s.avoid_when), ''), avoid_when),
           story_updated_at = now()
     where id = s.poi_id;

    update public.poi_story_submissions
       set status = 'rejected', review_note = 'superseded', reviewed_by = auth.uid(), reviewed_at = now()
     where poi_id = s.poi_id and status = 'pending' and created_at < s.created_at;
  end if;
end;
$$;

-- ── 3. "Confirmed by people who went" ──────────────────────────────────────
-- Counts only, never who. Public: it is the badge that replaces stars.
create or replace function public.poi_confirmations(p_poi_keys text[])
returns table (poi_key text, yes int, no int)
language sql
stable
security definer
set search_path = public
as $$
  select f.poi_key,
         count(*) filter (where f.matched)::int,
         count(*) filter (where not f.matched)::int
    from public.story_feedback f
   where f.poi_key = any(p_poi_keys)
   group by f.poi_key;
$$;
revoke all on function public.poi_confirmations(text[]) from public;
grant execute on function public.poi_confirmations(text[]) to anon, authenticated;

-- ── 4. Network numbers, one source for routte.to, admin and the keynote ───
create or replace function public.network_stats(p_city text default 'Chiang Mai')
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'city', p_city,
    'target', 300,
    'ready', (select count(*) from public.pois p
               where p.is_active and p.city ilike p_city || '%'
                 and coalesce(p.story, '') <> '' and cardinality(p.best_time) > 0),
    'stories', (select count(*) from public.pois p
                 where p.is_active and p.city ilike p_city || '%' and coalesce(p.story, '') <> ''),
    'candidates', (select count(*) from public.pois p
                    where p.city ilike p_city || '%' and p.curation_status = 'candidate'),
    'live_now', (select count(distinct u.poi_id) from public.poi_live_updates u
                  where u.city ilike p_city || '%' and u.expires_at > now()),
    'confirmations', (select count(*) from public.story_feedback f
                       join public.pois p on p.id = f.poi_id
                      where f.matched and p.city ilike p_city || '%')
  );
$$;
revoke all on function public.network_stats(text) from public;
grant execute on function public.network_stats(text) to anon, authenticated;
