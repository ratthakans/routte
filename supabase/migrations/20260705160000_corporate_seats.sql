-- =====================================================================
-- ROUTTE — Corporate seats: a company sponsors a paid tier for its
-- domain-verified employees, up to a seat cap. (Billing to the company is
-- a sales/invoice process, out of band; this handles allocation.)
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.corporate_accounts (
  community_id text,  -- placeholder, replaced below
  seats_total  int NOT NULL DEFAULT 0,
  tier_granted text CHECK (tier_granted IN ('nomad','vip')),
  active       boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now()
);
-- (recreate cleanly with correct types if it didn't exist as intended)
DROP TABLE IF EXISTS public.corporate_accounts;
CREATE TABLE public.corporate_accounts (
  community_id uuid PRIMARY KEY REFERENCES public.communities(id) ON DELETE CASCADE,
  seats_total  int NOT NULL DEFAULT 0,
  tier_granted text CHECK (tier_granted IN ('nomad','vip')),
  active       boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.corporate_accounts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Corp account readable to its admins" ON public.corporate_accounts;
CREATE POLICY "Corp account readable to its admins" ON public.corporate_accounts
  FOR SELECT TO authenticated
  USING (public.is_community_admin(community_id) OR has_role(auth.uid(), 'admin'::app_role));

-- seed Microsoft: 10 seats granting Routter (nomad)
INSERT INTO public.corporate_accounts (community_id, seats_total, tier_granted)
SELECT id, 10, 'nomad' FROM public.communities WHERE slug = 'microsoft'
ON CONFLICT (community_id) DO NOTHING;

-- seats used = distinct holders of the corporate badge
CREATE OR REPLACE FUNCTION public.corporate_seats_used(_community_id uuid)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(DISTINCT ub.user_id)::int
  FROM public.user_badges ub
  JOIN public.badges b ON b.id = ub.badge_id AND b.community_id = _community_id
  WHERE ub.expires_at IS NULL OR ub.expires_at > now();
$$;
REVOKE EXECUTE ON FUNCTION public.corporate_seats_used(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.corporate_seats_used(uuid) TO authenticated;

-- join_community now sponsors the corporate tier when a seat is available
CREATE OR REPLACE FUNCTION public.join_community(p_community_id uuid, p_code text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE cm public.communities%ROWTYPE; v_badge uuid; v_email text; v_exp timestamptz;
        corp public.corporate_accounts%ROWTYPE; v_used int;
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
    WHERE community_id = p_community_id AND source IN ('community','corporate') AND status = 'active' LIMIT 1;
  IF v_badge IS NULL THEN RETURN jsonb_build_object('ok', false, 'reason', 'no_badge'); END IF;

  v_exp := CASE WHEN cm.badge_days IS NULL THEN NULL ELSE now() + make_interval(days => cm.badge_days) END;
  INSERT INTO public.user_badges(user_id, badge_id, issued_via, expires_at)
    VALUES (auth.uid(), v_badge, cm.join_policy, v_exp)
    ON CONFLICT (user_id, badge_id) DO UPDATE SET expires_at = EXCLUDED.expires_at, issued_via = EXCLUDED.issued_via;

  -- corporate: sponsor the granted tier if a seat is available
  IF cm.type = 'corporate' THEN
    SELECT * INTO corp FROM public.corporate_accounts WHERE community_id = p_community_id AND active;
    IF FOUND AND corp.tier_granted IS NOT NULL THEN
      SELECT public.corporate_seats_used(p_community_id) INTO v_used;
      IF v_used <= corp.seats_total THEN
        INSERT INTO public.user_subscriptions(user_id, tier, status, provider, updated_at)
          VALUES (auth.uid(), corp.tier_granted, 'active', 'corporate', now())
          ON CONFLICT (user_id) DO UPDATE SET tier = corp.tier_granted, status = 'active', provider = 'corporate', updated_at = now();
      END IF;
    END IF;
  END IF;

  RETURN jsonb_build_object('ok', true, 'badge_id', v_badge, 'name', cm.name, 'icon', cm.icon);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.join_community(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_community(uuid, text) TO authenticated;
