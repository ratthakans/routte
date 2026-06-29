-- Admin analytics RPCs. All SECURITY DEFINER (to aggregate across all users,
-- bypassing per-user RLS) and gated by has_role(admin) so only admins can call.

-- High-level KPIs for the overview.
create or replace function public.admin_overview()
returns json language plpgsql security definer set search_path = public as $$
declare result json;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'admin only'; end if;
  select json_build_object(
    'total_pois',        (select count(*) from pois),
    'active_pois',       (select count(*) from pois where is_active),
    'total_users',       (select count(*) from profiles),
    'new_users_7d',      (select count(*) from profiles where created_at > now() - interval '7 days'),
    'total_reviews',     (select count(*) from poi_reviews),
    'saved_routes',      (select count(*) from saved_routes),
    'routes_30d',        (select count(*) from analytics_events where event = 'route_generated' and created_at > now() - interval '30 days'),
    'routes_7d',         (select count(*) from analytics_events where event = 'route_generated' and created_at > now() - interval '7 days'),
    'active_users_30d',  (select count(distinct user_id) from analytics_events where user_id is not null and created_at > now() - interval '30 days'),
    'trips_completed_30d',(select count(*) from analytics_events where event = 'stop_completed' and created_at > now() - interval '30 days')
  ) into result;
  return result;
end; $$;

-- Popular POIs — aggregated from the stops inside generated routes
-- (saved_routes.payload), enriched with visit counts from stop_feedback.
-- (The curated `pois` catalog is empty in this project, so route stops are the
-- real popularity signal.)
create or replace function public.admin_popular_pois(_limit int default 25)
returns table(name text, city text, category text, appearances bigint, avg_rating numeric, visits bigint)
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'admin only'; end if;
  return query
    with stops as (
      select coalesce(nullif(sr.city, ''), '—') as city,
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

-- Routes generated per day (time series).
create or replace function public.admin_routes_daily(_days int default 30)
returns table(day date, routes bigint)
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'admin only'; end if;
  return query
    select d::date as day, coalesce(c.routes, 0) as routes
    from generate_series(current_date - (_days - 1), current_date, interval '1 day') d
    left join (
      select created_at::date as day, count(*) routes
      from analytics_events
      where event = 'route_generated' and created_at > now() - (_days || ' days')::interval
      group by 1
    ) c on c.day = d::date
    order by day;
end; $$;

-- Top cities by routes generated.
create or replace function public.admin_top_cities(_days int default 30, _limit int default 10)
returns table(city text, routes bigint)
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'admin only'; end if;
  return query
    select coalesce(nullif(props->>'city', ''), 'Unknown') as city, count(*) as routes
    from analytics_events
    where event = 'route_generated' and created_at > now() - (_days || ' days')::interval
    group by 1
    order by routes desc
    limit _limit;
end; $$;

-- Behavior funnel (counts of key events in the window).
create or replace function public.admin_funnel(_days int default 30)
returns json language plpgsql security definer set search_path = public as $$
declare result json;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'admin only'; end if;
  select json_build_object(
    'onboarding_completed', (select count(*) from analytics_events where event = 'onboarding_completed' and created_at > now() - (_days||' days')::interval),
    'route_generated',      (select count(*) from analytics_events where event = 'route_generated'      and created_at > now() - (_days||' days')::interval),
    'stop_arrived',         (select count(*) from analytics_events where event = 'stop_arrived'         and created_at > now() - (_days||' days')::interval),
    'feedback_submitted',   (select count(*) from analytics_events where event = 'feedback_submitted'   and created_at > now() - (_days||' days')::interval)
  ) into result;
  return result;
end; $$;

-- Raw event counts (what users do most).
create or replace function public.admin_event_counts(_days int default 30)
returns table(event text, count bigint)
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'admin only'; end if;
  return query
    select e.event, count(*) as count
    from analytics_events e
    where e.created_at > now() - (_days || ' days')::interval
    group by e.event
    order by count desc;
end; $$;

-- Vibe suggestion performance (impressions vs taps).
create or replace function public.admin_vibe_perf()
returns table(vibe_type text, impressions bigint, taps bigint, ctr numeric)
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'admin only'; end if;
  return query
    select v.vibe_type,
           sum(v.impressions)::bigint as impressions,
           sum(v.taps)::bigint as taps,
           round(case when sum(v.impressions) > 0 then sum(v.taps)::numeric / sum(v.impressions) * 100 else 0 end, 1) as ctr
    from vibe_performance v
    group by v.vibe_type
    order by taps desc;
end; $$;

grant execute on function public.admin_overview() to authenticated;
grant execute on function public.admin_popular_pois(int) to authenticated;
grant execute on function public.admin_routes_daily(int) to authenticated;
grant execute on function public.admin_top_cities(int, int) to authenticated;
grant execute on function public.admin_funnel(int) to authenticated;
grant execute on function public.admin_event_counts(int) to authenticated;
grant execute on function public.admin_vibe_perf() to authenticated;
