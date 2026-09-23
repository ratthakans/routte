-- Experience network — the schema behind "Don't search the city. Experience it."
--
--   1. POIs become Experience Objects: a story, the person behind the place,
--      the moods it carries and where to go next.
--   2. Venues tell their story through a submission that a curator reviews
--      before it reaches any route. Unreviewed venue copy is advertising, and
--      advertising is the thing Routte exists to route around.
--   3. Venues post one-tap live signals (sold out, live music tonight, quiet
--      now…) that expire on their own.
--   4. Money stops touching the ranking: the +15 quality bonus for a paid POI
--      subscription is gone, and a story earns the bonus instead.
--   5. poi_interactions learns 'shown' and 'routed', so a venue can see how
--      often it was discovered and added to a Routte.
--   6. merchant_home_stats: the four numbers on the merchant Home screen.
--   7. update_my_place: a venue edits its own facts (hours, phone…) without
--      being able to touch its ranking or its story.
--   8. early_access_signups: the Routte 100 list from routte.to.
--
-- Every client feature built on this degrades quietly until it is applied:
-- the apps read these columns and tables defensively.

-- ── 1. Experience Object layers ────────────────────────────────────────────
alter table public.pois
  add column if not exists story text,
  add column if not exists story_source text,
  add column if not exists host_name text,
  add column if not exists host_role text,
  add column if not exists since_year int,
  add column if not exists moods text[] not null default '{}',
  add column if not exists pairs_with uuid[] not null default '{}',
  add column if not exists story_updated_at timestamptz;

do $$ begin
  alter table public.pois add constraint pois_story_source_check
    check (story_source is null or story_source in ('merchant', 'curator', 'community'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.pois add constraint pois_since_year_check
    check (since_year is null or since_year between 1800 and 2100);
exception when duplicate_object then null; end $$;

-- `mood` was a single word; an experience usually carries more than one.
update public.pois set moods = array[mood]
where mood is not null and mood <> '' and cardinality(moods) = 0;

-- ── 2. Story submissions (venue → curator → route) ─────────────────────────
create table if not exists public.poi_story_submissions (
  id           uuid primary key default gen_random_uuid(),
  poi_id       uuid not null references public.pois(id) on delete cascade,
  submitted_by uuid not null default auth.uid(),
  story        text not null check (char_length(story) between 40 and 1200),
  host_name    text check (host_name is null or char_length(host_name) <= 80),
  host_role    text check (host_role is null or char_length(host_role) <= 80),
  since_year   int  check (since_year is null or since_year between 1800 and 2100),
  moods        text[] not null default '{}',
  best_time    text[] not null default '{}',
  status       text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  review_note  text,
  reviewed_by  uuid,
  reviewed_at  timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists idx_story_sub_status on public.poi_story_submissions (status, created_at);
create index if not exists idx_story_sub_poi on public.poi_story_submissions (poi_id, created_at desc);

alter table public.poi_story_submissions enable row level security;

drop policy if exists "Venue submits its own story" on public.poi_story_submissions;
create policy "Venue submits its own story" on public.poi_story_submissions
  for insert to authenticated
  with check (
    submitted_by = auth.uid()
    and status = 'pending'
    and exists (select 1 from public.pois p where p.id = poi_id and p.claimed_by = auth.uid())
  );

drop policy if exists "Venue reads its own submissions" on public.poi_story_submissions;
create policy "Venue reads its own submissions" on public.poi_story_submissions
  for select to authenticated
  using (exists (select 1 from public.pois p where p.id = poi_id and p.claimed_by = auth.uid()));

drop policy if exists "Admins manage story submissions" on public.poi_story_submissions;
create policy "Admins manage story submissions" on public.poi_story_submissions
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

-- Approve (optionally with the curator's edit) or reject one submission.
-- Approving copies it onto the POI and retires older pending ones.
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
         review_note = p_note,
         reviewed_by = auth.uid(),
         reviewed_at = now()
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
           story_updated_at = now()
     where id = s.poi_id;

    update public.poi_story_submissions
       set status = 'rejected', review_note = 'superseded', reviewed_by = auth.uid(), reviewed_at = now()
     where poi_id = s.poi_id and status = 'pending' and created_at < s.created_at;
  end if;
end;
$$;
revoke all on function public.review_poi_story(uuid, boolean, text, text) from public;
grant execute on function public.review_poi_story(uuid, boolean, text, text) to authenticated;

-- ── 3. Live signals ────────────────────────────────────────────────────────
create table if not exists public.poi_live_updates (
  id         uuid primary key default gen_random_uuid(),
  poi_id     uuid not null references public.pois(id) on delete cascade,
  kind       text not null check (kind in ('sold_out', 'closing_early', 'live_music', 'special', 'busy', 'quiet')),
  note       text check (note is null or char_length(note) <= 120),
  city       text,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  check (expires_at > created_at and expires_at <= created_at + interval '24 hours')
);
create index if not exists idx_live_poi on public.poi_live_updates (poi_id, expires_at desc);
create index if not exists idx_live_city on public.poi_live_updates (city, expires_at desc);

create or replace function public.poi_live_updates_fill_city()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  select split_part(city, ',', 1) into new.city from public.pois where id = new.poi_id;
  return new;
end;
$$;
drop trigger if exists poi_live_updates_city on public.poi_live_updates;
create trigger poi_live_updates_city before insert on public.poi_live_updates
  for each row execute function public.poi_live_updates_fill_city();

alter table public.poi_live_updates enable row level security;

-- A live signal is public the moment it is posted — that is the point of it —
-- and invisible the moment it expires.
drop policy if exists "Live signals are public while live" on public.poi_live_updates;
create policy "Live signals are public while live" on public.poi_live_updates
  for select to anon, authenticated
  using (expires_at > now());

drop policy if exists "Venue reads its own live signals" on public.poi_live_updates;
create policy "Venue reads its own live signals" on public.poi_live_updates
  for select to authenticated
  using (exists (select 1 from public.pois p where p.id = poi_id and p.claimed_by = auth.uid()));

drop policy if exists "Admins read all live signals" on public.poi_live_updates;
create policy "Admins read all live signals" on public.poi_live_updates
  for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));

-- Posting goes through post_live_update() so the replace rules below hold;
-- there is deliberately no INSERT/UPDATE/DELETE policy for clients.

-- Post a signal. One live signal per kind per venue, and busy/quiet cancel
-- each other — a place cannot be both at once.
create or replace function public.post_live_update(
  p_poi_id uuid,
  p_kind text,
  p_hours numeric default null,
  p_note text default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_hours numeric;
begin
  if not exists (select 1 from public.pois where id = p_poi_id and claimed_by = auth.uid())
     and not public.has_role(auth.uid(), 'admin') then
    raise exception 'not_your_venue';
  end if;
  if p_kind not in ('sold_out', 'closing_early', 'live_music', 'special', 'busy', 'quiet') then
    raise exception 'bad_kind';
  end if;
  -- Crowd signals go stale fast; everything else lasts the evening.
  v_hours := least(24, greatest(0.5, coalesce(p_hours,
    case when p_kind in ('busy', 'quiet') then 2 else 8 end)));

  -- End (not delete) whatever this replaces, so the history survives.
  update public.poi_live_updates
     set expires_at = greatest(created_at + interval '1 second', now())
   where poi_id = p_poi_id
     and expires_at > now()
     and (kind = p_kind
          or (p_kind = 'busy' and kind = 'quiet')
          or (p_kind = 'quiet' and kind = 'busy'));

  insert into public.poi_live_updates (poi_id, kind, note, created_by, expires_at)
  values (p_poi_id, p_kind, nullif(btrim(p_note), ''), auth.uid(), now() + make_interval(mins => (v_hours * 60)::int))
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.post_live_update(uuid, text, numeric, text) from public;
grant execute on function public.post_live_update(uuid, text, numeric, text) to authenticated;

create or replace function public.clear_live_update(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.poi_live_updates u
     set expires_at = greatest(u.created_at + interval '1 second', now())
   where u.id = p_id
     and u.expires_at > now()
     and (exists (select 1 from public.pois p where p.id = u.poi_id and p.claimed_by = auth.uid())
          or public.has_role(auth.uid(), 'admin'));
end;
$$;
revoke all on function public.clear_live_update(uuid) from public;
grant execute on function public.clear_live_update(uuid) to authenticated;

-- Realtime: the member app hears a venue's signal the moment it is posted.
alter table public.poi_live_updates replica identity full;
do $$
begin
  alter publication supabase_realtime add table public.poi_live_updates;
exception when duplicate_object then null;
end;
$$;

-- ── 4. Quality score without the paid bonus ────────────────────────────────
-- The old view gave any POI with a live poi_subscriptions row +15. Paid
-- placement in a product whose promise is "Routte understands experience"
-- would make every "Why Routte picked this" line a lie, so it goes. A
-- reviewed story and a named host earn points instead. `tier` stays as an
-- always-null column so get_poi_quality() keeps its signature.
drop materialized view if exists public.poi_quality;
create materialized view public.poi_quality as
with base as (
  select
    p.id as poi_id,
    p.name,
    p.city,
    p.verified,
    p.claimed_by is not null as claimed,
    coalesce(p.rating, 0) as rating_raw,
    p.reviews,
    p.photo_url is not null or p.cover_photo_url is not null as has_photo,
    p.story is not null and p.story <> '' as has_story,
    p.host_name is not null and p.host_name <> '' as has_host
  from public.pois p
  where p.is_active = true
),
review_stats as (
  select
    r.poi_key,
    avg(r.rating)::numeric as avg_review,
    count(*)::int as review_count,
    max(r.created_at) as last_review_at
  from public.poi_reviews r
  group by r.poi_key
)
select
  b.poi_id,
  b.name,
  b.city,
  least(100,
    greatest(0,
      (coalesce(greatest(b.rating_raw, rs.avg_review), 0) / 5.0) * 20 +
      least(coalesce(rs.review_count, 0), 50) * 0.2 +
      (case when b.has_photo then 10 else 0 end) +
      (case when b.claimed then 15 else 0 end) +
      (case when b.verified then 20 else 0 end) +
      (case when b.has_story then 10 else 0 end) +
      (case when b.has_host then 5 else 0 end) +
      (case
        when rs.last_review_at is null then 0
        when rs.last_review_at > now() - interval '30 days' then 10
        when rs.last_review_at > now() - interval '180 days' then 5
        else 0
      end)
    )
  )::int as quality_score,
  b.verified,
  b.claimed,
  coalesce(rs.review_count, 0) as review_count,
  coalesce(rs.avg_review, b.rating_raw) as avg_review,
  null::text as tier,
  now() as computed_at
from base b
left join review_stats rs on rs.poi_key = b.poi_id::text;

create unique index if not exists idx_poi_quality_poi_id on public.poi_quality (poi_id);
create index if not exists idx_poi_quality_city_score on public.poi_quality (city, quality_score desc);

-- ── 5. Interaction vocabulary ──────────────────────────────────────────────
--   shown  — the POI appeared as a stop in a Routte someone generated
--   routed — the POI was in a Routte someone actually started
alter table public.poi_interactions drop constraint if exists poi_interactions_action_check;
alter table public.poi_interactions add constraint poi_interactions_action_check
  check (action in ('viewed', 'picked', 'wishlisted', 'visited', 'skipped', 'affiliate_click', 'shown', 'routed'));

-- ── 6. Merchant Home numbers ───────────────────────────────────────────────
-- Matches both interaction keys a venue can be logged under: 'db:<pois.id>'
-- (catalog stops — what the app writes today) and 'gp:<place_id>' (stops that
-- came from Google). merchant_poi_analytics only matched the second, so a
-- catalog venue's funnel read zero.
create or replace function public.merchant_home_stats(p_poi_id uuid, p_days int default 7)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_owner uuid;
  v_place text;
  v_keys  text[];
  v_since timestamptz := now() - (greatest(coalesce(p_days, 7), 1) || ' days')::interval;
begin
  select claimed_by, place_id into v_owner, v_place from public.pois where id = p_poi_id;
  if not found then raise exception 'poi_not_found'; end if;
  if v_owner is distinct from auth.uid() and not public.has_role(auth.uid(), 'admin') then
    raise exception 'not_your_venue';
  end if;
  v_keys := array['db:' || p_poi_id::text];
  if v_place is not null and v_place <> '' then v_keys := v_keys || ('gp:' || v_place); end if;

  return jsonb_build_object(
    'days', greatest(coalesce(p_days, 7), 1),
    'discovered', (select count(distinct user_id) from public.poi_interactions
                   where poi_id = any(v_keys) and action in ('shown', 'viewed') and created_at >= v_since),
    'added',      (select count(distinct user_id) from public.poi_interactions
                   where poi_id = any(v_keys) and action in ('routed', 'picked') and created_at >= v_since),
    'arrived',    (select count(distinct u) from (
                     select user_id u from public.poi_interactions
                      where poi_id = any(v_keys) and action = 'visited' and created_at >= v_since
                     union
                     select user_id u from public.redemptions
                      where poi_id = p_poi_id and status = 'confirmed' and created_at >= v_since
                   ) a),
    'saved',      (select count(distinct user_id) from public.poi_interactions
                   where poi_id = any(v_keys) and action = 'wishlisted' and created_at >= v_since),
    -- Who found you, only in groups of 3+ so no single traveller is identifiable.
    'travellers', (select coalesce(jsonb_agg(jsonb_build_object('persona', persona, 'n', n) order by n desc), '[]'::jsonb)
                   from (
                     select t.persona, count(distinct i.user_id) n
                       from public.poi_interactions i
                       join public.user_taste_profile t on t.user_id = i.user_id
                      where i.poi_id = any(v_keys) and i.created_at >= v_since and t.persona is not null
                      group by t.persona
                     having count(distinct i.user_id) >= 3
                      order by n desc
                      limit 3
                   ) g)
  );
end;
$$;
revoke all on function public.merchant_home_stats(uuid, int) from public;
grant execute on function public.merchant_home_stats(uuid, int) to authenticated;

-- ── 7. A venue edits its own facts ─────────────────────────────────────────
-- Only the plain facts. Ranking inputs (verified, priority_score) and the
-- story are not reachable from here.
create or replace function public.update_my_place(
  p_poi_id uuid,
  p_opening_hours text default null,
  p_phone text default null,
  p_price_range text default null,
  p_website text default null,
  p_social_url text default null,
  p_cover_photo_url text default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.pois where id = p_poi_id and claimed_by = auth.uid()) then
    raise exception 'not_your_venue';
  end if;
  update public.pois set
    opening_hours   = coalesce(nullif(btrim(p_opening_hours), ''), opening_hours),
    phone           = coalesce(nullif(btrim(p_phone), ''), phone),
    price_range     = coalesce(nullif(btrim(p_price_range), ''), price_range),
    website         = coalesce(nullif(btrim(p_website), ''), website),
    social_url      = coalesce(nullif(btrim(p_social_url), ''), social_url),
    cover_photo_url = coalesce(nullif(btrim(p_cover_photo_url), ''), cover_photo_url)
  where id = p_poi_id;
end;
$$;
revoke all on function public.update_my_place(uuid, text, text, text, text, text, text) from public;
grant execute on function public.update_my_place(uuid, text, text, text, text, text, text) to authenticated;

-- ── 8. Routte 100 sign-ups ─────────────────────────────────────────────────
create table if not exists public.early_access_signups (
  id         uuid primary key default gen_random_uuid(),
  email      text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  name       text check (name is null or char_length(name) <= 120),
  city       text check (city is null or char_length(city) <= 80),
  why        text check (why is null or char_length(why) <= 500),
  source     text check (source is null or char_length(source) <= 40),
  status     text not null default 'new' check (status in ('new', 'invited', 'declined')),
  created_at timestamptz not null default now()
);
create unique index if not exists idx_early_access_email on public.early_access_signups (lower(email));

alter table public.early_access_signups enable row level security;

-- Write-only for the public: a sign-up form must never be a way to read the list.
drop policy if exists "Anyone can sign up" on public.early_access_signups;
create policy "Anyone can sign up" on public.early_access_signups
  for insert to anon, authenticated
  with check (status = 'new');

drop policy if exists "Admins manage sign-ups" on public.early_access_signups;
create policy "Admins manage sign-ups" on public.early_access_signups
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));
