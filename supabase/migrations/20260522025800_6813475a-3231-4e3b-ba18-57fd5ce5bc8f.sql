
REVOKE ALL ON public.poi_quality FROM anon, authenticated;
REVOKE ALL ON FUNCTION public.refresh_poi_quality() FROM anon, authenticated, public;
REVOKE ALL ON FUNCTION public.get_poi_quality(uuid[]) FROM anon, authenticated, public;
