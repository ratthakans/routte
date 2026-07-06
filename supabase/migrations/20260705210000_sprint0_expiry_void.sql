-- Sprint 0 hardening: enforce subscription expiry at the scanner, + void RPC.

-- (A2) effective_badges must honour expires_at — an expired Trip Pass / sub
-- must not still hand out the tier-gated perk. This is the gate used by
-- verify_redemption (v_badges).
CREATE OR REPLACE FUNCTION public.effective_badges(_user_id uuid)
 RETURNS uuid[]
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  WITH sub AS (
    SELECT COALESCE(
      (SELECT CASE
                WHEN us.status = 'active'
                 AND (us.expires_at IS NULL OR us.expires_at > now())
                THEN us.tier ELSE 'free'
              END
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
$function$;

-- (A4) void a merchant's own pending 'verified' redemption (scan cancelled /
-- closed before confirm) so it stops burning the member's daily limit and
-- polluting stats. Owner-checked, only voids not-yet-confirmed rows.
CREATE OR REPLACE FUNCTION public.void_redemption(p_redemption_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_poi uuid; v_status text;
BEGIN
  SELECT poi_id, status INTO v_poi, v_status
    FROM public.redemptions WHERE id = p_redemption_id;
  IF v_poi IS NULL THEN RETURN jsonb_build_object('ok', false, 'reason', 'not_found'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.pois WHERE id = v_poi AND claimed_by = auth.uid()) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_your_venue');
  END IF;
  IF v_status <> 'verified' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_voidable');
  END IF;
  UPDATE public.redemptions
     SET status = 'voided'
   WHERE id = p_redemption_id AND status = 'verified';
  RETURN jsonb_build_object('ok', true);
END $function$;

REVOKE ALL ON FUNCTION public.void_redemption(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.void_redemption(uuid) TO authenticated;
