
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

  -- only admins or the claimer can view
  IF NOT (has_role(auth.uid(), 'admin'::app_role) OR poi_row.claimed_by = auth.uid()) THEN
    RETURN jsonb_build_object('error', 'forbidden');
  END IF;

  SELECT count(*) FILTER (WHERE action = 'view'),
         count(*) FILTER (WHERE action = 'pick'),
         count(*) FILTER (WHERE action = 'wishlist'),
         count(*) FILTER (WHERE action = 'visit')
  INTO views_30d, picks_30d, wishlist_30d, visits_30d
  FROM public.poi_interactions
  WHERE poi_id = key AND created_at > now() - interval '30 days';

  SELECT count(*) FILTER (WHERE visited),
         count(*) FILTER (WHERE rating IS NOT NULL),
         round(avg(rating)::numeric, 2)
  INTO arrivals, rated_total, avg_rating
  FROM public.stop_feedback
  WHERE poi_id = key AND created_at > now() - interval '30 days';

  -- city peer benchmark (avg over other POIs in same city, last 30d)
  WITH city_pois AS (
    SELECT id FROM public.pois
    WHERE city ILIKE (split_part(poi_row.city, ',', 1) || '%')
      AND id <> _poi_id AND is_active
  ),
  per_poi AS (
    SELECT cp.id,
      (SELECT count(*) FROM public.poi_interactions pi
         WHERE pi.poi_id = 'db:' || cp.id::text
           AND pi.action = 'pick' AND pi.created_at > now() - interval '30 days') AS picks,
      (SELECT count(*) FROM public.poi_interactions pi
         WHERE pi.poi_id = 'db:' || cp.id::text
           AND pi.action = 'visit' AND pi.created_at > now() - interval '30 days') AS visits,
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

REVOKE EXECUTE ON FUNCTION public.get_poi_partner_stats(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_poi_partner_stats(uuid) TO authenticated;
