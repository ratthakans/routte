-- Sprint C — data trust surface. Before selling aggregate data we need:
--   1. a member opt-out that actually removes them from the sold aggregate
--   2. a per-key k-anonymity floor (default 5) so a buyer can't request k=1
-- The merchant's own-venue analytics are first-party (their customers) and are
-- NOT affected — only the platform-wide market_intelligence aggregate is.

-- ── 1. Member consent ───────────────────────────────────────────────────────
create table if not exists public.user_data_consent (
  user_id    uuid primary key default auth.uid(),
  opted_out  boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.user_data_consent enable row level security;

drop policy if exists "Own consent readable" on public.user_data_consent;
create policy "Own consent readable" on public.user_data_consent
  for select using (user_id = auth.uid());

create or replace function public.set_data_consent(p_opted_out boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  insert into public.user_data_consent (user_id, opted_out, updated_at)
  values (auth.uid(), p_opted_out, now())
  on conflict (user_id) do update set opted_out = excluded.opted_out, updated_at = now();
  return jsonb_build_object('ok', true, 'opted_out', p_opted_out);
end;
$$;
revoke all on function public.set_data_consent(boolean) from public;
grant execute on function public.set_data_consent(boolean) to authenticated;

create or replace function public.get_data_consent()
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select opted_out from public.user_data_consent where user_id = auth.uid()), false);
$$;
revoke all on function public.get_data_consent() from public;
grant execute on function public.get_data_consent() to authenticated;

-- ── 2. Recompute aggregate, excluding opted-out members ─────────────────────
create or replace function public._market_intelligence_compute(p_days int, p_k int)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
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
      'generations',  (select count(*) from route_generations where created_at >= v_since and user_id <> all(v_out)),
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
$$;
revoke all on function public._market_intelligence_compute(int, int) from public;
grant execute on function public._market_intelligence_compute(int, int) to service_role;

-- ── 3. Per-key k floor ──────────────────────────────────────────────────────
alter table public.data_api_keys add column if not exists min_k int not null default 5;

-- New keys sold to real buyers get a k>=5 floor; mint keeps returning plaintext once.
create or replace function public.mint_data_api_key(p_org text, p_plan text default 'trends')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v_key text; v_prefix text;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if coalesce(btrim(p_org), '') = '' then raise exception 'org_required'; end if;
  v_key := 'rtk_live_' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  v_prefix := left(v_key, 13);
  insert into public.data_api_keys (org, key_hash, key_prefix, plan, min_k)
  values (left(btrim(p_org), 200), encode(digest(v_key, 'sha256'), 'hex'), v_prefix,
          case when p_plan in ('snapshot','trends','api') then p_plan else 'trends' end, 5);
  return jsonb_build_object('ok', true, 'key', v_key, 'prefix', v_prefix);
end;
$$;
revoke all on function public.mint_data_api_key(text, text) from public;
grant execute on function public.mint_data_api_key(text, text) to authenticated;
