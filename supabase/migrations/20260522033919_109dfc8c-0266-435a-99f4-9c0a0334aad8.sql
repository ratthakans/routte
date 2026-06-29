
REVOKE EXECUTE ON FUNCTION public.approve_poi_claim(uuid, text) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.reject_poi_claim(uuid, text) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.approve_poi_claim(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reject_poi_claim(uuid, text) TO authenticated;
