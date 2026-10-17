-- Chiang Mai's First 300 + speed (2026-10-17). Re-runnable: if exists / create
-- or replace / cron.schedule (replaces a job of the same name) throughout.
-- Apply as one file inside a transaction (README → "Applying a migration");
-- never `db push`.
--
--  1. poi_writeups.source may be 'interim': a facts-only note (name, kind,
--     area, hours, price) written by curate-city for a real place with no local
--     knowledge yet. The engine uses it only until a local's story/host/tips
--     exist, then writes the place again (source 'engine'). Read access is the
--     existing "Writeups follow their place" policy: a row is visible exactly
--     when its place is (active non-demo pois, demo only with can_see_demo()).
--  2. curate_runs + curate_lease() / curate_finish(): one curate-city run at a
--     time per city, its counters (Google / Claude calls, outcomes), and the
--     done flag. curate_finish(done) unschedules the city's cron job itself.
--  3. Cron curate-chiang-mai (every minute, temporary): POST curate-city with
--     x-maint-secret from the vault; no-op once the run is done.
--  4. seed_hot_routes() + cron seed-hot-routes: before the morning (06:30–06:55
--     Bangkok), warm the 24 most likely Chiang Mai days — the request a member
--     with default choices sends (city 'Chiang Mai, Thailand', no interests, no
--     mood), th/en × morning/afternoon/evening × walk/car × 4 or 6 stops — with
--     refresh:true, 4 per slot. A day still fresh for 36h+ is skipped.
-- route_cache TTL (12h → 72h) and discover_cache TTL (1h → 24h) are in the
-- edge functions (generate-route, discover-pois), not here.

-- ── 1. poi_writeups.source ──────────────────────────────────────────────────
alter table public.poi_writeups drop constraint if exists poi_writeups_source_check;
alter table public.poi_writeups add constraint poi_writeups_source_check
  check (source = any (array['engine', 'admin', 'interim']));
comment on column public.poi_writeups.source is
  'engine: written from local knowledge (basis = its fingerprint). admin: edited in Admin (locked). interim: facts-only note by curate-city, used only while the place has no local knowledge (basis ''interim:v1'').';

-- ── 2. curate runs ──────────────────────────────────────────────────────────
create table if not exists public.curate_runs (
  city        text primary key,
  lease_until timestamptz,
  done_at     timestamptz,
  stats       jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);
alter table public.curate_runs enable row level security;
revoke all on public.curate_runs from anon, authenticated;
comment on table public.curate_runs is
  'curate-city progress per city: lease (one run at a time), summed counters, done_at. Service role only.';

-- Take the city's lease for p_seconds. NULL = another run holds it.
-- Otherwise {done, stats}.
create or replace function public.curate_lease(p_city text, p_seconds int)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v jsonb;
begin
  insert into public.curate_runs (city, lease_until)
  values (p_city, now() + make_interval(secs => greatest(10, least(p_seconds, 600))))
  on conflict (city) do update
     set lease_until = excluded.lease_until, updated_at = now()
   where public.curate_runs.lease_until is null or public.curate_runs.lease_until < now()
  returning jsonb_build_object('done', done_at is not null, 'stats', stats) into v;
  return v;
end;
$$;

-- Release the lease, add this run's counters, and when done stamp done_at and
-- unschedule the city's cron job (curate-<city>, e.g. curate-chiang-mai).
create or replace function public.curate_finish(p_city text, p_delta jsonb, p_done boolean)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_job text := 'curate-' || regexp_replace(lower(trim(p_city)), '[^a-z0-9]+', '-', 'g');
begin
  update public.curate_runs r
     set stats = (
           select coalesce(jsonb_object_agg(k, coalesce((r.stats ->> k)::numeric, 0) + coalesce((p_delta ->> k)::numeric, 0)), '{}'::jsonb)
             from jsonb_object_keys(r.stats || coalesce(p_delta, '{}'::jsonb)) as k
         ),
         lease_until = null,
         done_at = case when p_done then coalesce(r.done_at, now()) else r.done_at end,
         updated_at = now()
   where r.city = p_city;
  if p_done then
    begin
      perform cron.unschedule(j.jobid) from cron.job j where j.jobname = v_job;
    exception when others then
      raise warning 'curate_finish: could not unschedule % (%)', v_job, sqlerrm;
    end;
  end if;
end;
$$;

revoke execute on function public.curate_lease(text, int) from public, anon, authenticated;
revoke execute on function public.curate_finish(text, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.curate_lease(text, int) to service_role;
grant execute on function public.curate_finish(text, jsonb, boolean) to service_role;

-- ── 3. cron: curate-chiang-mai (temporary) ──────────────────────────────────
-- Every minute; a run holds the lease ~150s, so overlapping calls answer
-- {busy:true} and cost nothing. Removes itself (curate_finish) when done; the
-- WHERE keeps it silent should the unschedule ever fail.
select cron.schedule('curate-chiang-mai', '* * * * *', $cron$
  select net.http_post(
    url := 'https://hykhcatdsydtdhtgwrrb.supabase.co/functions/v1/curate-city',
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'x-maint-secret',(select decrypted_secret from vault.decrypted_secrets where trim(name) = 'push_secret' limit 1)
    ),
    body := '{"city":"Chiang Mai","target":300,"batch":10}'::jsonb,
    timeout_milliseconds := 150000
  )
  where not exists (select 1 from public.curate_runs where city = 'Chiang Mai' and done_at is not null)
$cron$);

-- ── 4. seed_hot_routes ──────────────────────────────────────────────────────
-- Same request shape as refresh_hot_route_cache (refresh:true, apikey,
-- x-maint-secret). The key generate-route builds for it is
--   v5:chiang mai, thailand::<transport>::<daypart>::::::<lang>::<stops>
-- — the same as a member's with those choices (no interests, no mood), as long
-- as no live signal is up (then both carry the same ::live: suffix).
-- p_slot 0–5 picks 4 of the 24 combos; NULL = from the clock (23:30 → 0, 23:35 → 1, …).
create or replace function public.seed_hot_routes(p_slot int default null)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_secret text;
  v_url text := 'https://hykhcatdsydtdhtgwrrb.supabase.co/functions/v1/generate-route';
  v_key text := 'sb_publishable_BQ8-Q8MtMbZuQjTcwgKsaA_m9augZ5-';
  v_city text := 'Chiang Mai, Thailand';
  v_slot int := coalesce(p_slot, greatest(0, least(5, (extract(minute from now())::int - 30) / 5)));
  r record;
  n int := 0;
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where trim(name) = 'push_secret' limit 1;
  if v_secret is null or v_secret = '' then
    raise warning 'seed_hot_routes: vault push_secret missing — nothing seeded';
    return 0;
  end if;
  for r in
    with combos as (
      select l.lang, d.daypart, t.transport, s.stops,
             row_number() over (order by s.stops, d.ord, t.transport desc, l.lang desc) - 1 as i
        from (values ('th'), ('en')) l(lang)
       cross join (values ('morning', 1), ('afternoon', 2), ('evening', 3)) d(daypart, ord)
       cross join (values ('walk'), ('car')) t(transport)
       cross join (values (4), (6)) s(stops)
    )
    select c.* from combos c
     where c.i / 4 = v_slot
       and not exists (
         select 1 from public.route_cache rc
          where rc.cache_key = 'v5:' || lower(v_city) || '::' || c.transport || '::' || c.daypart || '::::::' || c.lang || '::' || c.stops
            and rc.expires_at > now() + interval '36 hours'
       )
  loop
    perform net.http_post(
      url := v_url,
      body := jsonb_build_object(
        'city', v_city,
        'transport', r.transport,
        'daypart', r.daypart,
        'interests', '[]'::jsonb,
        'mood', null,
        'lang', r.lang,
        'stops', r.stops,
        'refresh', true
      ),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', v_key,
        'x-maint-secret', v_secret
      ),
      timeout_milliseconds := 90000
    );
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke execute on function public.seed_hot_routes(int) from public, anon, authenticated;

-- 23:30–23:55 UTC = 06:30–06:55 Bangkok, 4 days per slot (24 a night at most).
select cron.schedule('seed-hot-routes', '30,35,40,45,50,55 23 * * *', $cron$ select public.seed_hot_routes(); $cron$);
