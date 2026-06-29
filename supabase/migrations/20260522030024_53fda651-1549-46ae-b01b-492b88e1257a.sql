
CREATE OR REPLACE FUNCTION public.refresh_city_poi_trends()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  REFRESH MATERIALIZED VIEW CONCURRENTLY public.city_poi_trends;
$$;
REVOKE ALL ON FUNCTION public.refresh_city_poi_trends() FROM anon, authenticated, public;

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;
