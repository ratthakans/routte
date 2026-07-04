-- Admin review fixes: repair the poi_interactions pipeline, moderation policy,
-- web_vitals abuse hole, and admin RPC accuracy.

-- 1. poi_interactions: allow affiliate_click (StopModal has been writing it
--    into a CHECK that rejected it, silently losing every row).
alter table public.poi_interactions
  drop constraint poi_interactions_action_check;
alter table public.poi_interactions
  add constraint poi_interactions_action_check
  check (action in ('viewed','picked','wishlisted','visited','skipped','affiliate_click'));

-- 2. get_poi_partner_stats counted present-tense actions ('view','pick',...)
--    that the CHECK constraint makes unwritable — every stat was structurally
--    zero. Align to the real past-tense values.
CREATE OR REPLACE FUNCTION public.get_poi_partner_stats(_poi_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  poi_row public.pois%ROWTYPE;
  key text := 'db:' || _poi_id::text;
  views_30d bigint; picks_30d bigint; wishlist_30d bigint; visits_30d bigint;
  arrivals bigint; rated_total bigint; avg_rating numeric;
  peer_picks numeric; peer_visits numeric; peer_rating numeric; peer_count bigint;
BEGIN
  SELECT * INTO poi_row FROM public.pois WHERE id = _poi_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'POI not found');
  END IF;

  IF NOT (has_role(auth.uid(), 'admin'::app_role) OR poi_row.claimed_by = auth.uid()) THEN
    RETURN jsonb_build_object('error', 'forbidden');
  END IF;

  SELECT count(*) FILTER (WHERE action = 'viewed'),
         count(*) FILTER (WHERE action = 'picked'),
         count(*) FILTER (WHERE action = 'wishlisted'),
         count(*) FILTER (WHERE action = 'visited')
  INTO views_30d, picks_30d, wishlist_30d, visits_30d
  FROM public.poi_interactions
  WHERE poi_id = key AND created_at > now() - interval '30 days';

  SELECT count(*) FILTER (WHERE visited),
         count(*) FILTER (WHERE rating IS NOT NULL),
         round(avg(rating)::numeric, 2)
  INTO arrivals, rated_total, avg_rating
  FROM public.stop_feedback
  WHERE poi_id = key AND created_at > now() - interval '30 days';

  WITH city_pois AS (
    SELECT id FROM public.pois
    WHERE city ILIKE (split_part(poi_row.city, ',', 1) || '%')
      AND id <> _poi_id AND is_active
  ),
  per_poi AS (
    SELECT cp.id,
      (SELECT count(*) FROM public.poi_interactions pi
         WHERE pi.poi_id = 'db:' || cp.id::text
           AND pi.action = 'picked' AND pi.created_at > now() - interval '30 days') AS picks,
      (SELECT count(*) FROM public.poi_interactions pi
         WHERE pi.poi_id = 'db:' || cp.id::text
           AND pi.action = 'visited' AND pi.created_at > now() - interval '30 days') AS visits,
      (SELECT avg(rating) FROM public.stop_feedback sf
         WHERE sf.poi_id = 'db:' || cp.id::text
           AND sf.rating IS NOT NULL
           AND sf.created_at > now() - interval '30 days') AS rating
    FROM city_pois cp
  )
  SELECT round(avg(picks)::numeric, 1), round(avg(visits)::numeric, 1),
         round(avg(rating)::numeric, 2), count(*)
  INTO peer_picks, peer_visits, peer_rating, peer_count
  FROM per_poi;

  RETURN jsonb_build_object(
    'poi', jsonb_build_object(
      'id', poi_row.id, 'name', poi_row.name, 'city', poi_row.city,
      'type', poi_row.type, 'verified', poi_row.verified,
      'claimed_by', poi_row.claimed_by, 'photo_url', poi_row.photo_url
    ),
    'window_days', 30,
    'views', views_30d,
    'picks', picks_30d,
    'wishlist', wishlist_30d,
    'visits', visits_30d,
    'arrivals', arrivals,
    'completion_rate',
       CASE WHEN picks_30d > 0 THEN round((arrivals::numeric / picks_30d) * 100, 1) ELSE NULL END,
    'avg_rating', avg_rating,
    'ratings_count', rated_total,
    'peer', jsonb_build_object(
      'avg_picks', coalesce(peer_picks, 0),
      'avg_visits', coalesce(peer_visits, 0),
      'avg_rating', peer_rating,
      'sample_size', coalesce(peer_count, 0)
    )
  );
END;
$$;

-- 3. Moderation actually works: admins may delete any review.
create policy "Admins delete any review"
  on public.poi_reviews for delete to authenticated
  using (public.has_role(auth.uid(), 'admin'));

-- 4. web_vitals: drop the anonymous insert hole. The log-web-vital edge
--    function writes with the service role (bypasses RLS), so nothing breaks.
drop policy if exists "anyone can insert web vitals" on public.web_vitals;

-- 5. admin_overview now honors the dashboard's 7/30/90-day selector.
drop function if exists public.admin_overview();
create or replace function public.admin_overview(_days int default 30)
returns json language plpgsql security definer set search_path = public as $$
declare result json;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'admin only'; end if;
  select json_build_object(
    'window_days',       _days,
    'total_pois',        (select count(*) from pois),
    'active_pois',       (select count(*) from pois where is_active),
    'total_users',       (select count(*) from profiles),
    'new_users_7d',      (select count(*) from profiles where created_at > now() - interval '7 days'),
    'total_reviews',     (select count(*) from poi_reviews),
    'saved_routes',      (select count(*) from saved_routes),
    'routes',            (select count(*) from analytics_events where event = 'route_generated' and created_at > now() - (_days || ' days')::interval),
    'routes_7d',         (select count(*) from analytics_events where event = 'route_generated' and created_at > now() - interval '7 days'),
    'active_users',      (select count(distinct user_id) from analytics_events where user_id is not null and created_at > now() - (_days || ' days')::interval),
    'trips_completed',   (select count(*) from analytics_events where event = 'stop_completed' and created_at > now() - (_days || ' days')::interval)
  ) into result;
  return result;
end; $$;
grant execute on function public.admin_overview(int) to authenticated;

-- 6. Popular POIs: normalize the free-text city ("Bangkok" vs "Bangkok,
--    Thailand") so the same place doesn't split into separate rows.
drop function if exists public.admin_popular_pois(int);
create or replace function public.admin_popular_pois(_limit int default 25)
returns table(name text, city text, category text, appearances bigint, avg_rating numeric, visits bigint)
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'admin only'; end if;
  return query
    with stops as (
      select trim(split_part(coalesce(nullif(sr.city, ''), '—'), ',', 1)) as city,
             (s->>'name') as nm,
             (s->>'category') as category,
             nullif(s->>'rating', '')::numeric as rating
      from saved_routes sr, jsonb_array_elements(sr.payload->'stops') s
      where sr.payload ? 'stops' and (s->>'name') is not null
    ),
    fb as (
      select poi_name, count(*) filter (where visited) as visits
      from stop_feedback group by poi_name
    )
    select st.nm, st.city, max(st.category),
           count(*)::bigint,
           round(avg(st.rating), 1),
           coalesce(max(fb.visits), 0)::bigint
    from stops st
    left join fb on fb.poi_name = st.nm
    group by st.nm, st.city
    order by count(*) desc, round(avg(st.rating), 1) desc nulls last
    limit _limit;
end; $$;
grant execute on function public.admin_popular_pois(int) to authenticated;

-- 7. Per-user drill-down for the admin Users view.
create or replace function public.admin_user_detail(_user_id uuid)
returns json language plpgsql security definer set search_path = public as $$
declare result json;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'admin only'; end if;
  select json_build_object(
    'routes_saved',  (select count(*) from saved_routes where user_id = _user_id),
    'reviews',       (select count(*) from poi_reviews where user_id = _user_id),
    'picks',         (select count(*) from picks where user_id = _user_id),
    'wishlist',      (select count(*) from wishlist where user_id = _user_id),
    'events_30d',    (select count(*) from analytics_events where user_id = _user_id and created_at > now() - interval '30 days'),
    'last_event_at', (select max(created_at) from analytics_events where user_id = _user_id),
    'recent_cities', (select coalesce(json_agg(distinct trim(split_part(city, ',', 1))), '[]'::json) from saved_routes where user_id = _user_id and city is not null)
  ) into result;
  return result;
end; $$;
grant execute on function public.admin_user_detail(uuid) to authenticated;
