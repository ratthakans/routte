CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT auth.uid() IS NOT NULL
    AND _user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.user_roles
      WHERE user_id = auth.uid()
        AND role = _role
    )
$function$;

REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;

DROP POLICY IF EXISTS "Active POIs visible to all" ON public.pois;
CREATE POLICY "Active POIs visible to all"
ON public.pois
FOR SELECT
TO public
USING (is_active = true);

CREATE POLICY "Admins can view all POIs"
ON public.pois
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "POI photos viewable when poi active or admin" ON public.poi_photos;
CREATE POLICY "Active POI photos visible to all"
ON public.poi_photos
FOR SELECT
TO public
USING (
  EXISTS (
    SELECT 1 FROM public.pois p
    WHERE p.id = poi_photos.poi_id
      AND p.is_active = true
  )
);

CREATE POLICY "Admins can view all POI photos"
ON public.poi_photos
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role));