-- =====================================================================
-- ROUTTE Passport — Phase 1 (W1 backend core)
-- Scan → verify → record loop: tokens, badges, deals, redemptions.
--
-- Grounding decisions (see engineering spec):
--   * Merchant authority = ownership of a claimed POI (pois.claimed_by),
--     which approve_poi_claim() already sets. No new merchants table,
--     no new app_role enum value (avoids "unsafe use of new enum value"
--     in the same migration).
--   * All sensitive writes go through SECURITY DEFINER RPCs. RLS is
--     deny-by-default; clients never INSERT/UPDATE redemptions/tokens.
--   * Tier lives in user_subscriptions (already exists). Pilot sets tiers
--     manually; billing webhooks write the same column later.
-- =====================================================================

-- ---------- helper: numeric rank of a deal value (percent vs freebie) ----------
-- percent -> its pct; freebie -> 100 (a free item generally beats a %).
CREATE OR REPLACE FUNCTION public.deal_value_rank(v jsonb)
RETURNS numeric LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN v ? 'pct' THEN (v->>'pct')::numeric ELSE 100 END;
$$;

-- ---------- helper: human-readable value ----------
CREATE OR REPLACE FUNCTION public.deal_value_desc(v jsonb)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN v ? 'pct' THEN (v->>'pct') || '% off'
    ELSE 'Free ' || COALESCE(v->>'item', 'item')
  END;
$$;

-- =====================================================================
-- TABLES
-- =====================================================================

-- ---------- redemption_tokens : short-lived, single-use QR payload ----------
CREATE TABLE IF NOT EXISTS public.redemption_tokens (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  used_at    timestamptz,                 -- NULL until atomically claimed
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_redemption_tokens_live
  ON public.redemption_tokens(id) WHERE used_at IS NULL;
ALTER TABLE public.redemption_tokens ENABLE ROW LEVEL SECURITY;
-- (no policies -> no client access at all; RPC-only)

-- ---------- badges : status emblems (tier + community) ----------
CREATE TABLE IF NOT EXISTS public.badges (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name         text NOT NULL,
  icon         text NOT NULL DEFAULT '🎫',
  source       text NOT NULL CHECK (source IN ('tier','community')),
  tier         text,           -- set when source='tier' (free|nomad|vip)
  community_id uuid,           -- set when source='community' (P2 FK -> communities)
  status       text NOT NULL DEFAULT 'active' CHECK (status IN ('active','retired')),
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_badges_tier
  ON public.badges(tier) WHERE source = 'tier';
ALTER TABLE public.badges ENABLE ROW LEVEL SECURITY;

-- ---------- user_badges : community badges a person holds (tier is derived) ----------
CREATE TABLE IF NOT EXISTS public.user_badges (
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  badge_id   uuid NOT NULL REFERENCES public.badges(id) ON DELETE CASCADE,
  issued_via text,
  expires_at timestamptz,       -- required for community badges (R6: stale badge)
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, badge_id)
);
ALTER TABLE public.user_badges ENABLE ROW LEVEL SECURITY;

-- ---------- deals : a perk at a POI, gated by badges ----------
CREATE TABLE IF NOT EXISTS public.deals (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poi_id          uuid NOT NULL REFERENCES public.pois(id) ON DELETE CASCADE,
  created_by      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title           text,
  kind            text NOT NULL CHECK (kind IN ('percent','freebie')),
  base_value      jsonb NOT NULL,                        -- {pct:15} | {item:'filter coffee'}
  required_badges uuid[] NOT NULL DEFAULT '{}',          -- empty = any member
  limit_per_day   int NOT NULL DEFAULT 1 CHECK (limit_per_day >= 1),
  status          text NOT NULL DEFAULT 'draft'
                    CHECK (status IN ('draft','pending','published','paused','rejected')),
  admin_note      text,
  reviewed_by     uuid,
  reviewed_at     timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_deals_poi_live
  ON public.deals(poi_id) WHERE status = 'published';
CREATE INDEX IF NOT EXISTS idx_deals_creator ON public.deals(created_by);
ALTER TABLE public.deals ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER trg_deals_updated_at
  BEFORE UPDATE ON public.deals
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ---------- deal_badge_overrides : per-badge custom value ----------
CREATE TABLE IF NOT EXISTS public.deal_badge_overrides (
  deal_id  uuid NOT NULL REFERENCES public.deals(id) ON DELETE CASCADE,
  badge_id uuid NOT NULL REFERENCES public.badges(id) ON DELETE CASCADE,
  value    jsonb NOT NULL,                               -- {pct:20} | {item:'…'}
  PRIMARY KEY (deal_id, badge_id)
);
ALTER TABLE public.deal_badge_overrides ENABLE ROW LEVEL SECURITY;

-- ---------- redemptions : the scan log ----------
CREATE TABLE IF NOT EXISTS public.redemptions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  deal_id      uuid REFERENCES public.deals(id) ON DELETE SET NULL,
  user_id      uuid REFERENCES auth.users(id) ON DELETE SET NULL,  -- null for manual_entry
  poi_id       uuid NOT NULL REFERENCES public.pois(id) ON DELETE CASCADE,
  badge_id     uuid,                                     -- which badge won (attribution)
  value_desc   text,
  amount       numeric,
  status       text NOT NULL CHECK (status IN ('verified','confirmed','voided','manual_entry')),
  client_key   text UNIQUE,                              -- idempotency for offline sync (R9)
  created_at   timestamptz NOT NULL DEFAULT now(),
  confirmed_at timestamptz
);
CREATE INDEX IF NOT EXISTS idx_redemptions_user_deal_day
  ON public.redemptions(user_id, deal_id, created_at);
CREATE INDEX IF NOT EXISTS idx_redemptions_poi_day
  ON public.redemptions(poi_id, created_at);
ALTER TABLE public.redemptions ENABLE ROW LEVEL SECURITY;

-- =====================================================================
-- SEED : three tier badges
-- =====================================================================
INSERT INTO public.badges(name, icon, source, tier)
  SELECT 'Free Passport','🟢','tier','free'
  WHERE NOT EXISTS (SELECT 1 FROM public.badges WHERE source='tier' AND tier='free');
INSERT INTO public.badges(name, icon, source, tier)
  SELECT 'Nomad Passport','🟠','tier','nomad'
  WHERE NOT EXISTS (SELECT 1 FROM public.badges WHERE source='tier' AND tier='nomad');
INSERT INTO public.badges(name, icon, source, tier)
  SELECT 'VIP Passport','👑','tier','vip'
  WHERE NOT EXISTS (SELECT 1 FROM public.badges WHERE source='tier' AND tier='vip');

-- =====================================================================
-- ROW LEVEL SECURITY POLICIES
-- =====================================================================

-- ---------- badges : world-readable (needed to render), admin writes ----------
DROP POLICY IF EXISTS "Badges readable" ON public.badges;
CREATE POLICY "Badges readable" ON public.badges
  FOR SELECT TO authenticated
  USING (status = 'active' OR has_role(auth.uid(), 'admin'::app_role));
DROP POLICY IF EXISTS "Admins manage badges" ON public.badges;
CREATE POLICY "Admins manage badges" ON public.badges
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- ---------- user_badges : own + admin read; writes admin/RPC only ----------
DROP POLICY IF EXISTS "Users read own badges" ON public.user_badges;
CREATE POLICY "Users read own badges" ON public.user_badges
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR has_role(auth.uid(), 'admin'::app_role));
DROP POLICY IF EXISTS "Admins manage user badges" ON public.user_badges;
CREATE POLICY "Admins manage user badges" ON public.user_badges
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- ---------- deals ----------
-- read: live deals to everyone, own drafts to the merchant, all to admin
DROP POLICY IF EXISTS "Deals readable" ON public.deals;
CREATE POLICY "Deals readable" ON public.deals
  FOR SELECT TO authenticated
  USING (
    status = 'published'
    OR created_by = auth.uid()
    OR has_role(auth.uid(), 'admin'::app_role)
  );
-- insert: only the POI owner, and only as a draft
DROP POLICY IF EXISTS "Merchant inserts own draft deal" ON public.deals;
CREATE POLICY "Merchant inserts own draft deal" ON public.deals
  FOR INSERT TO authenticated
  WITH CHECK (
    created_by = auth.uid()
    AND status = 'draft'
    AND EXISTS (SELECT 1 FROM public.pois p WHERE p.id = poi_id AND p.claimed_by = auth.uid())
  );
-- update: merchant edits own deal but can only ever land it in draft/pending
--         (R7: editing a published deal forces re-review; self-publish impossible)
DROP POLICY IF EXISTS "Merchant edits own deal" ON public.deals;
CREATE POLICY "Merchant edits own deal" ON public.deals
  FOR UPDATE TO authenticated
  USING (created_by = auth.uid())
  WITH CHECK (created_by = auth.uid() AND status IN ('draft','pending'));
-- delete: own drafts only
DROP POLICY IF EXISTS "Merchant deletes own draft" ON public.deals;
CREATE POLICY "Merchant deletes own draft" ON public.deals
  FOR DELETE TO authenticated
  USING (created_by = auth.uid() AND status = 'draft');
-- admin: full control (status transitions to published/paused/rejected)
DROP POLICY IF EXISTS "Admins manage deals" ON public.deals;
CREATE POLICY "Admins manage deals" ON public.deals
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- ---------- deal_badge_overrides : follow the parent deal ----------
DROP POLICY IF EXISTS "Overrides readable" ON public.deal_badge_overrides;
CREATE POLICY "Overrides readable" ON public.deal_badge_overrides
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.deals d WHERE d.id = deal_id
      AND (d.status = 'published' OR d.created_by = auth.uid()
           OR has_role(auth.uid(), 'admin'::app_role))
  ));
DROP POLICY IF EXISTS "Merchant manages overrides on editable deal" ON public.deal_badge_overrides;
CREATE POLICY "Merchant manages overrides on editable deal" ON public.deal_badge_overrides
  FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.deals d WHERE d.id = deal_id
      AND d.created_by = auth.uid() AND d.status IN ('draft','pending','rejected')
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.deals d WHERE d.id = deal_id
      AND d.created_by = auth.uid() AND d.status IN ('draft','pending','rejected')
  ));
DROP POLICY IF EXISTS "Admins manage overrides" ON public.deal_badge_overrides;
CREATE POLICY "Admins manage overrides" ON public.deal_badge_overrides
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- ---------- redemptions : member sees own, merchant sees venue's, admin all ----------
DROP POLICY IF EXISTS "Redemptions readable" ON public.redemptions;
CREATE POLICY "Redemptions readable" ON public.redemptions
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.pois p WHERE p.id = poi_id AND p.claimed_by = auth.uid())
    OR has_role(auth.uid(), 'admin'::app_role)
  );
-- no client INSERT/UPDATE/DELETE: writes happen only through RPCs (R3)

-- =====================================================================
-- RPCs
-- =====================================================================

-- ---------- effective_badges : tier badge + active community badges ----------
CREATE OR REPLACE FUNCTION public.effective_badges(_user_id uuid)
RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH sub AS (
    SELECT COALESCE(
      (SELECT CASE WHEN us.status = 'active' THEN us.tier ELSE 'free' END
         FROM public.user_subscriptions us WHERE us.user_id = _user_id),
      'free') AS tier
  )
  SELECT ARRAY(
    SELECT b.id FROM public.badges b, sub
      WHERE b.source = 'tier' AND b.status = 'active' AND b.tier = sub.tier
    UNION
    SELECT ub.badge_id FROM public.user_badges ub
      JOIN public.badges b2 ON b2.id = ub.badge_id AND b2.status = 'active'
      WHERE ub.user_id = _user_id
        AND (ub.expires_at IS NULL OR ub.expires_at > now())
  );
$$;
REVOKE EXECUTE ON FUNCTION public.effective_badges(uuid) FROM PUBLIC, anon, authenticated;

-- ---------- issue_redemption_token : member mints the QR payload ----------
CREATE OR REPLACE FUNCTION public.issue_redemption_token()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_allowed boolean; v_id uuid; v_exp timestamptz;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'unauthenticated');
  END IF;

  SELECT allowed INTO v_allowed
    FROM public.consume_rate_limit('redeem_token:' || auth.uid()::text, 10, 60);
  IF NOT v_allowed THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'rate_limited');
  END IF;

  v_exp := now() + interval '60 seconds';
  INSERT INTO public.redemption_tokens(user_id, expires_at)
    VALUES (auth.uid(), v_exp) RETURNING id INTO v_id;

  RETURN jsonb_build_object('ok', true, 'token', v_id, 'expires_at', v_exp);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.issue_redemption_token() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.issue_redemption_token() TO authenticated;

-- ---------- verify_redemption : the hot path (merchant scans member) ----------
CREATE OR REPLACE FUNCTION public.verify_redemption(p_token uuid, p_poi_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_member uuid;
  v_badges uuid[];
  v_deal_id uuid;
  v_limit int;
  v_value jsonb;
  v_won_badge uuid;
  v_count int;
  v_name text;
  v_tier text;
  v_icons text[];
  v_redemption uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'unauthenticated');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.pois WHERE id = p_poi_id AND claimed_by = auth.uid()) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_your_venue');
  END IF;

  -- 1 · atomically claim the token (kills replay R1 + double-scan R2)
  UPDATE public.redemption_tokens
     SET used_at = now()
   WHERE id = p_token AND used_at IS NULL AND expires_at > now()
   RETURNING user_id INTO v_member;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'expired_or_used');
  END IF;

  -- 2 · resolve the member's effective badges
  v_badges := public.effective_badges(v_member);

  -- 3 · best eligible deal at this venue (apply per-badge override, else base)
  SELECT d.id, d.limit_per_day, COALESCE(ov.value, d.base_value), ov.badge_id
    INTO v_deal_id, v_limit, v_value, v_won_badge
  FROM public.deals d
  LEFT JOIN LATERAL (
    SELECT o.value, o.badge_id
      FROM public.deal_badge_overrides o
     WHERE o.deal_id = d.id AND o.badge_id = ANY(v_badges)
     ORDER BY public.deal_value_rank(o.value) DESC
     LIMIT 1
  ) ov ON true
  WHERE d.poi_id = p_poi_id AND d.status = 'published'
    AND (cardinality(d.required_badges) = 0 OR d.required_badges && v_badges)
  ORDER BY public.deal_value_rank(COALESCE(ov.value, d.base_value)) DESC
  LIMIT 1;

  IF v_deal_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'no_deal_for_badges');
  END IF;

  -- 4 · daily limit, counted in the same transaction (R2)
  --     NOTE pilot uses server-day (UTC); per-venue tz is a P2 refinement.
  SELECT count(*) INTO v_count
    FROM public.redemptions r
   WHERE r.user_id = v_member AND r.deal_id = v_deal_id
     AND r.status IN ('verified','confirmed','manual_entry')
     AND r.created_at >= date_trunc('day', now());
  IF v_count >= v_limit THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'limit_reached');
  END IF;

  -- 5 · write the pending redemption
  INSERT INTO public.redemptions(deal_id, user_id, poi_id, badge_id, value_desc, status)
    VALUES (v_deal_id, v_member, p_poi_id, v_won_badge, public.deal_value_desc(v_value), 'verified')
    RETURNING id INTO v_redemption;

  -- verdict payload for the merchant device
  SELECT display_name INTO v_name FROM public.profiles WHERE user_id = v_member;
  SELECT COALESCE(CASE WHEN us.status = 'active' THEN us.tier ELSE 'free' END, 'free')
    INTO v_tier FROM public.user_subscriptions us WHERE us.user_id = v_member;
  SELECT COALESCE(array_agg(b.icon), '{}') INTO v_icons
    FROM public.badges b WHERE b.id = ANY(v_badges);

  RETURN jsonb_build_object(
    'ok', true,
    'redemption_id', v_redemption,
    'member_name', COALESCE(v_name, 'Member'),
    'tier', COALESCE(v_tier, 'free'),
    'value_desc', public.deal_value_desc(v_value),
    'badge_icons', to_jsonb(v_icons)
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.verify_redemption(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_redemption(uuid, uuid) TO authenticated;

-- ---------- confirm_redemption : staff applied the perk ----------
CREATE OR REPLACE FUNCTION public.confirm_redemption(p_redemption_id uuid, p_amount numeric DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_poi uuid; v_status text;
BEGIN
  SELECT poi_id, status INTO v_poi, v_status
    FROM public.redemptions WHERE id = p_redemption_id;
  IF v_poi IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.pois WHERE id = v_poi AND claimed_by = auth.uid()) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_your_venue');
  END IF;

  UPDATE public.redemptions
     SET status = 'confirmed', amount = p_amount, confirmed_at = now()
   WHERE id = p_redemption_id AND status = 'verified'
     AND created_at > now() - interval '10 minutes';
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false,
      'reason', CASE WHEN v_status = 'confirmed' THEN 'already_confirmed' ELSE 'expired' END);
  END IF;

  RETURN jsonb_build_object('ok', true);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.confirm_redemption(uuid, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_redemption(uuid, numeric) TO authenticated;

-- ---------- record_manual_redemption : offline honor-then-record (R9) ----------
CREATE OR REPLACE FUNCTION public.record_manual_redemption(
  p_poi_id uuid, p_deal_id uuid, p_client_key text, p_amount numeric DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.pois WHERE id = p_poi_id AND claimed_by = auth.uid()) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_your_venue');
  END IF;
  INSERT INTO public.redemptions(deal_id, poi_id, value_desc, amount, status, client_key)
    VALUES (p_deal_id, p_poi_id, 'manual entry', p_amount, 'manual_entry', p_client_key)
    ON CONFLICT (client_key) DO NOTHING;
  RETURN jsonb_build_object('ok', true);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.record_manual_redemption(uuid, uuid, text, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_manual_redemption(uuid, uuid, text, numeric) TO authenticated;

-- ---------- review_deal : the admin approval gate ----------
CREATE OR REPLACE FUNCTION public.review_deal(p_deal_id uuid, p_action text, p_reason text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_new text;
BEGIN
  IF NOT has_role(auth.uid(), 'admin'::app_role) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'forbidden');
  END IF;
  v_new := CASE p_action
    WHEN 'approve' THEN 'published'
    WHEN 'reject'  THEN 'rejected'
    WHEN 'pause'   THEN 'paused'
    WHEN 'unpause' THEN 'published'
    ELSE NULL END;
  IF v_new IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'bad_action');
  END IF;

  UPDATE public.deals
     SET status = v_new, admin_note = p_reason,
         reviewed_by = auth.uid(), reviewed_at = now()
   WHERE id = p_deal_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
  END IF;

  RETURN jsonb_build_object('ok', true, 'status', v_new);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.review_deal(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_deal(uuid, text, text) TO authenticated;
