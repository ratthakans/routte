-- Phase 4 — Market API: keyed, self-serve access to the anonymized aggregate.
-- The edge function `data-api` is the access boundary (validates the API key,
-- then calls _market_intelligence_compute via the service role).

create extension if not exists pgcrypto;

-- ── API keys (only the sha256 hash is stored; plaintext shown once at mint) ──
create table if not exists public.data_api_keys (
  id           uuid primary key default gen_random_uuid(),
  org          text not null,
  key_hash     text not null unique,
  key_prefix   text not null,               -- e.g. rtk_live_ab12 (for display only)
  plan         text not null default 'trends',
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  last_used_at timestamptz,
  call_count   integer not null default 0
);
alter table public.data_api_keys enable row level security;  -- deny by default

-- ── Historical report snapshots (for quarter-over-quarter / scheduled reports) ─
create table if not exists public.data_report_snapshots (
  id           uuid primary key default gen_random_uuid(),
  window_days  integer not null,
  payload      jsonb not null,
  created_at   timestamptz not null default now()
);
alter table public.data_report_snapshots enable row level security;  -- deny by default

-- ── Shared compute (no auth gate — callers are gated around it) ─────────────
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
begin
  return jsonb_build_object(
    'generated_at', now(),
    'window_days',  v_days,
    'k_anonymity',  v_k,
    'totals', jsonb_build_object(
      'trips',        (select count(*) from saved_routes where saved_at >= v_since),
      'generations',  (select count(*) from route_generations where created_at >= v_since),
      'redemptions',  (select count(*) from redemptions where status = 'confirmed' and created_at >= v_since),
      'baht_saved',   (select coalesce(sum(amount), 0) from redemptions where status = 'confirmed' and created_at >= v_since),
      'active_users', (select count(distinct user_id) from poi_interactions where created_at >= v_since)
    ),
    'top_cities', (
      select coalesce(jsonb_agg(jsonb_build_object('city', city, 'activity', activity, 'users', users) order by activity desc), '[]'::jsonb)
      from (
        select city, count(*) activity, count(distinct user_id) users
        from poi_interactions where created_at >= v_since and city is not null
        group by city having count(distinct user_id) >= v_k
      ) c
    ),
    'engagement', (select coalesce(jsonb_object_agg(action, n), '{}'::jsonb) from (select action, count(*) n from poi_interactions where created_at >= v_since group by action) a),
    'daypart',   (select coalesce(jsonb_object_agg(daypart, n), '{}'::jsonb) from (select daypart, count(*) n from saved_routes where saved_at >= v_since and daypart is not null group by daypart) d),
    'transport', (select coalesce(jsonb_object_agg(transport, n), '{}'::jsonb) from (select transport, count(*) n from saved_routes where saved_at >= v_since and transport is not null group by transport) tr)
  );
end;
$$;
revoke all on function public._market_intelligence_compute(int, int) from public;
grant execute on function public._market_intelligence_compute(int, int) to service_role;

-- market_intelligence (admin dashboard) now delegates to the shared compute.
create or replace function public.market_intelligence(p_days int default 30, p_k int default 1)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return public._market_intelligence_compute(p_days, p_k);
end;
$$;
revoke all on function public.market_intelligence(int, int) from public;
grant execute on function public.market_intelligence(int, int) to authenticated;

-- ── Admin key management ────────────────────────────────────────────────────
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
  insert into public.data_api_keys (org, key_hash, key_prefix, plan)
  values (left(btrim(p_org), 200), encode(digest(v_key, 'sha256'), 'hex'), v_prefix,
          case when p_plan in ('snapshot','trends','api') then p_plan else 'trends' end);
  return jsonb_build_object('ok', true, 'key', v_key, 'prefix', v_prefix);
end;
$$;
revoke all on function public.mint_data_api_key(text, text) from public;
grant execute on function public.mint_data_api_key(text, text) to authenticated;

create or replace function public.list_data_api_keys()
returns table (id uuid, org text, key_prefix text, plan text, active boolean, created_at timestamptz, last_used_at timestamptz, call_count int)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query
    select k.id, k.org, k.key_prefix, k.plan, k.active, k.created_at, k.last_used_at, k.call_count
    from public.data_api_keys k order by k.created_at desc;
end;
$$;
revoke all on function public.list_data_api_keys() from public;
grant execute on function public.list_data_api_keys() to authenticated;

create or replace function public.revoke_data_api_key(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  update public.data_api_keys set active = false where id = p_id;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.revoke_data_api_key(uuid) from public;
grant execute on function public.revoke_data_api_key(uuid) to authenticated;
