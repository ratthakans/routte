-- =====================================================================
-- ROUTTE — Community admin: let a community's organiser run its own events
-- and see member counts (self-serve, without the Routte super-admin).
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.community_admins (
  community_id uuid NOT NULL REFERENCES public.communities(id) ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (community_id, user_id)
);
ALTER TABLE public.community_admins ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "See my community admin rows" ON public.community_admins;
CREATE POLICY "See my community admin rows" ON public.community_admins
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR has_role(auth.uid(), 'admin'::app_role));
DROP POLICY IF EXISTS "Routte admins manage community admins" ON public.community_admins;
CREATE POLICY "Routte admins manage community admins" ON public.community_admins
  FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- helper: is the caller an admin of this community?
CREATE OR REPLACE FUNCTION public.is_community_admin(_community_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.community_admins WHERE community_id = _community_id AND user_id = auth.uid());
$$;
REVOKE EXECUTE ON FUNCTION public.is_community_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_community_admin(uuid) TO authenticated;

-- events: a community admin may create/manage events for their community
DROP POLICY IF EXISTS "Community admins manage own community events" ON public.events;
CREATE POLICY "Community admins manage own community events" ON public.events
  FOR ALL TO authenticated
  USING (community_id IS NOT NULL AND public.is_community_admin(community_id))
  WITH CHECK (community_id IS NOT NULL AND public.is_community_admin(community_id) AND created_by = auth.uid());

-- member count for a community (admin-only) — members = holders of its badge
CREATE OR REPLACE FUNCTION public.community_member_count(_community_id uuid)
RETURNS integer LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
  IF NOT (public.is_community_admin(_community_id) OR has_role(auth.uid(), 'admin'::app_role)) THEN
    RETURN 0;
  END IF;
  SELECT count(DISTINCT ub.user_id) INTO n
  FROM public.user_badges ub
  JOIN public.badges b ON b.id = ub.badge_id AND b.community_id = _community_id
  WHERE ub.expires_at IS NULL OR ub.expires_at > now();
  RETURN COALESCE(n, 0);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.community_member_count(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.community_member_count(uuid) TO authenticated;

-- ---------- seed: make the pilot account admin of Chiang Mai Nomads (demo) ----------
INSERT INTO public.community_admins (community_id, user_id)
SELECT c.id, 'a48ad285-08e0-4484-b5c1-ed3cd3dc60ce'::uuid
FROM public.communities c WHERE c.slug = 'cnx'
  -- production seed: skipped on a fresh database where that account doesn't exist
  AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id = 'a48ad285-08e0-4484-b5c1-ed3cd3dc60ce'::uuid)
ON CONFLICT DO NOTHING;
