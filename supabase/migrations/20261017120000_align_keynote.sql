-- Align the backend with the launch keynote (owner decisions 2026-10-17).
--
--  1. Walk Mode is free for everyone until 31 January 2027 (Bangkok end of
--     day): generate-route records those days as route_generations.kind
--     'walk_free', which the monthly allowance does not count. Then Pro-only.
--  2. Place text: "every word describing a place comes from a local; if
--     there's no local story Routte stays silent". Interim rows keep their
--     fact-like highlights, lose description/activity, and can't get prose
--     back (trigger). Cached days still carrying interim prose are dropped.
--  3. "Heard X / 300": public heard_stats().
--  4. Launch night 19 December 2026 at One Nimman (launch_events 'cm-2026').
--  5. Routte 100: Pro until 31 January 2027 (was 30 November 2026).
--  6. _market_intelligence_compute: generations = kind 'route' only.
--
-- Built on the live definitions (pg_get_functiondef, 2026-10-17). Re-runnable.
-- Apply BEFORE deploying generate-route (it passes p_kind) and AFTER
-- deploying curate-city (so no new interim prose lands after step 2) —
-- scripts/align-keynote-deploy.sh does it in that order.

-- ── 1. Walk Mode free during the launch period ─────────────────────────────
alter table public.route_generations add column if not exists kind text not null default 'route';
alter table public.route_generations drop constraint if exists route_generations_kind_check;
alter table public.route_generations add constraint route_generations_kind_check
  check (kind in ('route', 'walk_free'));
comment on column public.route_generations.kind is
  'route: counts against the free monthly allowance. walk_free: a free member''s Walk Mode during the launch period (generate-route WALK_FREE_UNTIL, default 2027-01-31T23:59:59+07:00) — recorded, not counted.';

-- The 2-argument version is replaced (not overloaded): a defaulted third
-- argument keeps every existing caller (p_user, p_limit) working.
drop function if exists public.reserve_route_generation(uuid, integer);
create or replace function public.reserve_route_generation(p_user uuid, p_limit integer, p_kind text default 'route')
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_used int;
  v_id uuid;
  v_kind text := case when p_kind = 'walk_free' then 'walk_free' else 'route' end;
begin
  perform pg_advisory_xact_lock(hashtext('routegen:' || p_user::text));
  if p_limit is not null then
    select count(*) into v_used from public.route_generations
     where user_id = p_user
       and kind <> 'walk_free'
       and created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc';
    if v_used >= p_limit then
      return jsonb_build_object('ok', false, 'used', v_used);
    end if;
  end if;
  insert into public.route_generations (user_id, kind) values (p_user, v_kind) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$function$;
revoke all on function public.reserve_route_generation(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.reserve_route_generation(uuid, integer, text) to service_role;

create or replace function public.my_routte_allowance()
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_tier text;
  v_used int;
  v_limit int := 10;
begin
  if v_uid is null then
    return null;
  end if;
  v_tier := public.member_tier(v_uid);
  -- Launch-period Walk Mode days (kind 'walk_free') are free: not counted.
  select count(*) into v_used
    from public.route_generations
   where user_id = v_uid
     and kind <> 'walk_free'
     and created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc';
  return jsonb_build_object(
    'tier', v_tier,
    'used', v_used,
    'limit', case when v_tier = 'pro' then null else v_limit end,
    'left', case when v_tier = 'pro' then null else greatest(v_limit - v_used, 0) end
  );
end;
$function$;

-- ── 2. Interim rows: facts only ────────────────────────────────────────────
update public.poi_writeups
   set description = null, activity = null, updated_at = now()
 where source = 'interim' and not locked
   and (description is not null or activity is not null);

create or replace function public.poi_writeups_interim_facts_only()
 returns trigger
 language plpgsql
 set search_path to 'public'
as $function$
begin
  -- An interim note is facts (highlights) only — never words about a place
  -- that no local said.
  if new.source = 'interim' and not coalesce(new.locked, false) then
    new.description := null;
    new.activity := null;
  end if;
  return new;
end;
$function$;
drop trigger if exists poi_writeups_interim_facts_only on public.poi_writeups;
create trigger poi_writeups_interim_facts_only
  before insert or update on public.poi_writeups
  for each row execute function public.poi_writeups_interim_facts_only();

comment on column public.poi_writeups.source is
  'engine: written from local knowledge (basis = its fingerprint). admin: edited in Admin (locked). interim: facts-only highlights by curate-city (kind, area, hours, price; description and activity always null), used only for the facts card while the place has no local knowledge.';

-- Shared days written before this carried interim prose for 72h.
delete from public.route_cache where payload::text ~ '"textOrigin": ?"interim"';

-- ── 3. "Heard X / 300" ─────────────────────────────────────────────────────
-- heard: active real (non-sample) places in the city with something a local
-- said — the engine's hasLocalKnowledge() (story / host / insider tip /
-- order this / best moment), without the transient live signals.
create or replace function public.heard_stats(p_city text default 'Chiang Mai')
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select jsonb_build_object(
    'city', p_city,
    'heard', count(*) filter (where
                nullif(btrim(coalesce(p.story, '')), '') is not null
             or nullif(btrim(coalesce(p.host_name, '')), '') is not null
             or nullif(btrim(coalesce(p.insider_tip, '')), '') is not null
             or nullif(btrim(coalesce(p.order_this, '')), '') is not null
             or nullif(btrim(coalesce(p.best_moment, '')), '') is not null),
    'target', 300,
    'places', count(*)
  )
    from public.pois p
   where p.is_active
     and coalesce(p.source, '') <> 'demo'
     and p.city ilike replace(replace(p_city, '%', ''), '_', '\_') || '%';
$function$;
revoke all on function public.heard_stats(text) from public;
grant execute on function public.heard_stats(text) to anon, authenticated, service_role;

-- ── 4. Launch night ────────────────────────────────────────────────────────
-- 19 December 2026; keep the time of day already set. A time that isn't set
-- stays null — the admin sets it, the migration doesn't invent one.
-- (launch_events has no venue column — One Nimman is in the page/email copy.)
update public.launch_events
   set starts_at = case
         when starts_at is null then null
         else (date '2026-12-19' + (starts_at at time zone 'Asia/Bangkok')::time) at time zone 'Asia/Bangkok'
       end,
       doors_at = case
         when doors_at is null then null
         else (date '2026-12-19' + (doors_at at time zone 'Asia/Bangkok')::time) at time zone 'Asia/Bangkok'
       end,
       updated_at = now()
 where event = 'cm-2026';

-- ── 5. Routte 100: Pro until 31 January 2027 ───────────────────────────────
create or replace function public._grant_routte100_pro(p_user uuid)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  -- End of 31 January 2027, Bangkok (launch keynote; was 2026-12-01).
  v_until constant timestamptz := '2027-02-01 00:00:00+07';
  v_existing public.user_subscriptions%rowtype;
begin
  if now() >= v_until then return; end if;
  select * into v_existing from public.user_subscriptions where user_id = p_user;
  -- A member already paying for Pro keeps their own subscription.
  if found and v_existing.provider in ('apple', 'stripe') and v_existing.status = 'active'
     and v_existing.tier = 'pro' and (v_existing.expires_at is null or v_existing.expires_at > now()) then
    return;
  end if;
  insert into public.user_subscriptions (user_id, tier, status, provider, provider_subscription_id, expires_at, updated_at)
  values (p_user, 'pro', 'active', 'routte100', 'routte100', v_until, now())
  on conflict (user_id) do update
    set tier = 'pro', status = 'active', provider = 'routte100',
        provider_subscription_id = 'routte100', expires_at = v_until, updated_at = now();
end;
$function$;
revoke all on function public._grant_routte100_pro(uuid) from public, anon, authenticated;
grant execute on function public._grant_routte100_pro(uuid) to service_role;

update public.user_subscriptions
   set expires_at = timestamptz '2027-02-01 00:00:00+07', updated_at = now()
 where provider = 'routte100' and status = 'active' and tier = 'pro'
   and expires_at = timestamptz '2026-12-01 00:00:00+07';

-- ── 6. Market intelligence: generations are Routtes ────────────────────────
-- Live definition (pg_get_functiondef, 2026-10-17); only 'generations' changes:
-- it counts kind 'route' as before step 1, and free launch-period Walk Mode
-- days are reported apart ('walk_free_generations') instead of inflating it.
create or replace function public._market_intelligence_compute(p_days integer, p_k integer)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_days  int := greatest(coalesce(p_days, 30), 1);
  v_k     int := greatest(coalesce(p_k, 1), 1);
  v_since timestamptz := now() - (v_days || ' days')::interval;
  v_out   uuid[];
begin
  select coalesce(array_agg(user_id), '{}') into v_out from public.user_data_consent where opted_out;

  return jsonb_build_object(
    'generated_at', now(),
    'window_days',  v_days,
    'k_anonymity',  v_k,
    'totals', jsonb_build_object(
      'trips',        (select count(*) from saved_routes where saved_at >= v_since and user_id <> all(v_out)),
      'generations',  (select count(*) from route_generations where created_at >= v_since and kind = 'route' and user_id <> all(v_out)),
      'walk_free_generations', (select count(*) from route_generations where created_at >= v_since and kind = 'walk_free' and user_id <> all(v_out)),
      'redemptions',  (select count(*) from redemptions where status = 'confirmed' and created_at >= v_since and user_id <> all(v_out)),
      'baht_saved',   (select coalesce(sum(amount), 0) from redemptions where status = 'confirmed' and created_at >= v_since and user_id <> all(v_out)),
      'active_users', (select count(distinct user_id) from poi_interactions where created_at >= v_since and user_id <> all(v_out))
    ),
    'top_cities', (
      select coalesce(jsonb_agg(jsonb_build_object('city', city, 'activity', activity, 'users', users) order by activity desc), '[]'::jsonb)
      from (
        select city, count(*) activity, count(distinct user_id) users
        from poi_interactions where created_at >= v_since and city is not null and user_id <> all(v_out)
        group by city having count(distinct user_id) >= v_k
      ) c
    ),
    'engagement', (select coalesce(jsonb_object_agg(action, n), '{}'::jsonb) from (select action, count(*) n from poi_interactions where created_at >= v_since and user_id <> all(v_out) group by action) a),
    'daypart',   (select coalesce(jsonb_object_agg(daypart, n), '{}'::jsonb) from (select daypart, count(*) n from saved_routes where saved_at >= v_since and daypart is not null and user_id <> all(v_out) group by daypart) d),
    'transport', (select coalesce(jsonb_object_agg(transport, n), '{}'::jsonb) from (select transport, count(*) n from saved_routes where saved_at >= v_since and transport is not null and user_id <> all(v_out) group by transport) tr)
  );
end;
$function$;
revoke all on function public._market_intelligence_compute(integer, integer) from public, anon, authenticated;
grant execute on function public._market_intelligence_compute(integer, integer) to service_role;
