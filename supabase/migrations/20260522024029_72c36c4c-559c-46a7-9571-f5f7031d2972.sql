
REVOKE SELECT ON public.city_poi_trends FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_city_trends(_city text, _limit int DEFAULT 20)
RETURNS TABLE (
  poi_id text,
  pick_count_30d bigint,
  wishlist_count_30d bigint,
  visit_count_30d bigint,
  view_count_30d bigint
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT poi_id, pick_count_30d, wishlist_count_30d, visit_count_30d, view_count_30d
  FROM public.city_poi_trends
  WHERE city ILIKE (_city || '%')
  ORDER BY (pick_count_30d * 3 + wishlist_count_30d * 2 + visit_count_30d * 4 + view_count_30d) DESC
  LIMIT _limit;
$$;

GRANT EXECUTE ON FUNCTION public.get_city_trends(text, int) TO anon, authenticated;
