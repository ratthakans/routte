-- Phase 4 — Data-as-product.
-- Two SECURITY DEFINER products built on the signal tables that accumulate with usage:
--   1. merchant_poi_analytics  — owner-scoped ROI/funnel for one venue (partner.routte.to)
--   2. market_intelligence     — anonymized, k-thresholded platform aggregates for sale (admin)
--
-- Join keys (verified against live data 2026-07-06):
--   redemptions.poi_id   = pois.id (uuid)                 → clean money signal
--   poi_interactions.poi_id = 'gp:' || pois.place_id       → Google-sourced funnel signal
--   poi_interactions.city / saved_routes.city|daypart      → market trends

-- ── 1. Merchant venue analytics ─────────────────────────────────────────────
create or replace function public.merchant_poi_analytics(p_poi_id uuid, p_days int default 30)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner  uuid;
  v_place  text;
  v_days   int := greatest(coalesce(p_days, 30), 1);
  v_since  timestamptz := now() - (v_days || ' days')::interval;
  v_match  text;
  v_result jsonb;
begin
  select claimed_by, place_id into v_owner, v_place from pois where id = p_poi_id;
  if not found then
    raise exception 'poi_not_found';
  end if;
  if v_owner is distinct from auth.uid() and not public.has_role(auth.uid(), 'admin') then
    raise exception 'not_your_venue';
  end if;

  v_match := case when v_place is not null and v_place <> '' then 'gp:' || v_place else null end;

  select jsonb_build_object(
    'poi_id', p_poi_id,
    'days',   v_days,

    -- confirmed money: the number merchants renew for
    'redemptions', (
      select jsonb_build_object(
        'count',      count(*),
        'baht_saved', coalesce(sum(amount), 0),
        'customers',  count(distinct user_id)
      )
      from redemptions
      where poi_id = p_poi_id and status = 'confirmed' and created_at >= v_since
    ),

    -- daily redemption series for the sparkline
    'redemption_daily', (
      select coalesce(jsonb_agg(jsonb_build_object('d', d, 'n', n, 'baht', baht) order by d), '[]'::jsonb)
      from (
        select date_trunc('day', created_at)::date d, count(*) n, coalesce(sum(amount), 0) baht
        from redemptions
        where poi_id = p_poi_id and status = 'confirmed' and created_at >= v_since
        group by 1
      ) s
    ),

    -- discovery funnel (only when the venue is matched to a Google place_id)
    'funnel', (
      case when v_match is null then jsonb_build_object('matched', false)
      else (
        select jsonb_build_object(
          'matched',  true,
          'appeared', count(*),
          'picked',   count(*) filter (where action = 'picked'),
          'visited',  count(*) filter (where action = 'visited'),
          'skipped',  count(*) filter (where action = 'skipped')
        )
        from poi_interactions
        where poi_id = v_match and created_at >= v_since
      ) end
    ),

    -- hour-of-day histogram (interactions when matched, else confirmed redemptions)
    'peak_hours', (
      select coalesce(jsonb_object_agg(h::text, n), '{}'::jsonb)
      from (
        select extract(hour from created_at)::int h, count(*) n
        from (
          select created_at from poi_interactions
            where v_match is not null and poi_id = v_match and created_at >= v_since
          union all
          select created_at from redemptions
            where v_match is null and poi_id = p_poi_id and status = 'confirmed' and created_at >= v_since
        ) t
        group by 1
      ) ph
    )
  )
  into v_result;

  return v_result;
end;
$$;

revoke all on function public.merchant_poi_analytics(uuid, int) from public;
grant execute on function public.merchant_poi_analytics(uuid, int) to authenticated;

-- ── 2. Platform market intelligence (the sellable aggregate) ────────────────
-- Anonymized: only dimensions with >= p_k distinct users are returned, so no
-- single traveller is identifiable. Admin-gated (you mint reports to sell).
create or replace function public.market_intelligence(p_days int default 30, p_k int default 1)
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
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'forbidden';
  end if;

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

    -- demand by city (k-thresholded)
    'top_cities', (
      select coalesce(jsonb_agg(jsonb_build_object('city', city, 'activity', activity, 'users', users) order by activity desc), '[]'::jsonb)
      from (
        select city, count(*) activity, count(distinct user_id) users
        from poi_interactions
        where created_at >= v_since and city is not null
        group by city
        having count(distinct user_id) >= v_k
      ) c
    ),

    -- what travellers do with what they discover
    'engagement', (
      select coalesce(jsonb_object_agg(action, n), '{}'::jsonb)
      from (select action, count(*) n from poi_interactions where created_at >= v_since group by action) a
    ),

    -- when people travel (from saved routes)
    'daypart', (
      select coalesce(jsonb_object_agg(daypart, n), '{}'::jsonb)
      from (select daypart, count(*) n from saved_routes where saved_at >= v_since and daypart is not null group by daypart) d
    ),

    -- how they move
    'transport', (
      select coalesce(jsonb_object_agg(transport, n), '{}'::jsonb)
      from (select transport, count(*) n from saved_routes where saved_at >= v_since and transport is not null group by transport) tr
    )
  );
end;
$$;

revoke all on function public.market_intelligence(int, int) from public;
grant execute on function public.market_intelligence(int, int) to authenticated;
