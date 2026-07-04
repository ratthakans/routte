-- =====================================================================
-- ROUTTE Passport — Phase 2: communities + join flow
--   * communities catalog (each has a community badge)
--   * join_community / leave_community RPCs (open / code / email-domain)
--   * joining = a user_badge for the community's badge → shows in the
--     passport badge wall + unlocks that badge's deals automatically
-- Builds on the Phase-1 badges / user_badges tables.
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.communities (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug          text UNIQUE NOT NULL,
  name          text NOT NULL,
  icon          text NOT NULL DEFAULT '🌐',
  type          text NOT NULL CHECK (type IN ('nomad_group','association','corporate','city')),
  description   text,
  join_policy   text NOT NULL DEFAULT 'open' CHECK (join_policy IN ('open','code','domain')),
  join_code     text,           -- for join_policy = 'code'
  email_domain  text,           -- for join_policy = 'domain'
  badge_days    int,            -- community badge validity (null = permanent)
  verified      boolean NOT NULL DEFAULT true,
  status        text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  created_at    timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.communities ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Communities readable" ON public.communities;
CREATE POLICY "Communities readable" ON public.communities
  FOR SELECT TO authenticated
  USING (status = 'active' OR has_role(auth.uid(), 'admin'::app_role));
DROP POLICY IF EXISTS "Admins manage communities" ON public.communities;
CREATE POLICY "Admins manage communities" ON public.communities
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- link badges -> communities now that the table exists
DO $$ BEGIN
  ALTER TABLE public.badges
    ADD CONSTRAINT badges_community_fk
    FOREIGN KEY (community_id) REFERENCES public.communities(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------- seed 3 communities, each with its own badge ----------
DO $$
DECLARE c uuid;
BEGIN
  -- Digital Nomads Thailand (open)
  IF NOT EXISTS (SELECT 1 FROM public.communities WHERE slug = 'dnt') THEN
    INSERT INTO public.communities(slug,name,icon,type,description,join_policy)
      VALUES ('dnt','Digital Nomads Thailand','🌴','nomad_group',
              'The largest nomad community in Thailand — meetups, tips, and partner perks.','open')
      RETURNING id INTO c;
    INSERT INTO public.badges(name,icon,source,community_id) VALUES ('Digital Nomads Thailand','🌴','community',c);
  END IF;
  -- Thai Programmer Association (code)
  IF NOT EXISTS (SELECT 1 FROM public.communities WHERE slug = 'tpa') THEN
    INSERT INTO public.communities(slug,name,icon,type,description,join_policy,join_code)
      VALUES ('tpa','Thai Programmer Association','💻','association',
              'Member perks for verified association members.','code','TPA2026')
      RETURNING id INTO c;
    INSERT INTO public.badges(name,icon,source,community_id) VALUES ('Thai Programmer Assoc.','💻','community',c);
  END IF;
  -- Chiang Mai Nomads (open, city)
  IF NOT EXISTS (SELECT 1 FROM public.communities WHERE slug = 'cnx') THEN
    INSERT INTO public.communities(slug,name,icon,type,description,join_policy)
      VALUES ('cnx','Chiang Mai Nomads','🏔️','city',
              'Everything for basing in Chiang Mai — work spots, cafés, and local deals.','open')
      RETURNING id INTO c;
    INSERT INTO public.badges(name,icon,source,community_id) VALUES ('Chiang Mai Nomads','🏔️','community',c);
  END IF;
END $$;

-- ---------- join_community ----------
CREATE OR REPLACE FUNCTION public.join_community(p_community_id uuid, p_code text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE cm public.communities%ROWTYPE; v_badge uuid; v_email text; v_exp timestamptz;
BEGIN
  IF auth.uid() IS NULL THEN RETURN jsonb_build_object('ok', false, 'reason', 'unauthenticated'); END IF;

  SELECT * INTO cm FROM public.communities WHERE id = p_community_id AND status = 'active';
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'not_found'); END IF;

  IF cm.join_policy = 'code' THEN
    IF p_code IS NULL OR lower(trim(p_code)) <> lower(trim(cm.join_code)) THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'bad_code');
    END IF;
  ELSIF cm.join_policy = 'domain' THEN
    SELECT email INTO v_email FROM auth.users WHERE id = auth.uid();
    IF v_email IS NULL OR lower(v_email) NOT LIKE '%@' || lower(cm.email_domain) THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'bad_domain');
    END IF;
  END IF;

  SELECT id INTO v_badge FROM public.badges
    WHERE community_id = p_community_id AND source = 'community' AND status = 'active' LIMIT 1;
  IF v_badge IS NULL THEN RETURN jsonb_build_object('ok', false, 'reason', 'no_badge'); END IF;

  v_exp := CASE WHEN cm.badge_days IS NULL THEN NULL ELSE now() + make_interval(days => cm.badge_days) END;

  INSERT INTO public.user_badges(user_id, badge_id, issued_via, expires_at)
    VALUES (auth.uid(), v_badge, cm.join_policy, v_exp)
    ON CONFLICT (user_id, badge_id) DO UPDATE SET expires_at = EXCLUDED.expires_at, issued_via = EXCLUDED.issued_via;

  RETURN jsonb_build_object('ok', true, 'badge_id', v_badge, 'name', cm.name, 'icon', cm.icon);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.join_community(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_community(uuid, text) TO authenticated;

-- ---------- leave_community ----------
CREATE OR REPLACE FUNCTION public.leave_community(p_community_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_badge uuid;
BEGIN
  IF auth.uid() IS NULL THEN RETURN jsonb_build_object('ok', false, 'reason', 'unauthenticated'); END IF;
  SELECT id INTO v_badge FROM public.badges WHERE community_id = p_community_id AND source = 'community' LIMIT 1;
  IF v_badge IS NULL THEN RETURN jsonb_build_object('ok', false, 'reason', 'not_found'); END IF;
  DELETE FROM public.user_badges WHERE user_id = auth.uid() AND badge_id = v_badge;
  RETURN jsonb_build_object('ok', true);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.leave_community(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.leave_community(uuid) TO authenticated;
