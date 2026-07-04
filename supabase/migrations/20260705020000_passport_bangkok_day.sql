-- =====================================================================
-- ROUTTE Passport — daily limit resets at Bangkok midnight (W5/C fix)
-- The per-day redemption limit was counting UTC days (reset at 07:00
-- Thailand). Count the Asia/Bangkok calendar day instead. Also schedules
-- the stale-redemption sweep via pg_cron when the extension is available.
-- =====================================================================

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
  v_allowed boolean;
  v_day_start timestamptz;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'unauthenticated');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.pois WHERE id = p_poi_id AND claimed_by = auth.uid()) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_your_venue');
  END IF;

  SELECT allowed INTO v_allowed
    FROM public.consume_rate_limit('verify:' || auth.uid()::text, 60, 60);
  IF NOT v_allowed THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'rate_limited');
  END IF;

  UPDATE public.redemption_tokens
     SET used_at = now()
   WHERE id = p_token AND used_at IS NULL AND expires_at > now()
   RETURNING user_id INTO v_member;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'expired_or_used');
  END IF;

  UPDATE public.redemptions
     SET status = 'voided'
   WHERE user_id = v_member AND status = 'verified'
     AND created_at < now() - interval '15 minutes';

  v_badges := public.effective_badges(v_member);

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

  -- start of the current Asia/Bangkok calendar day, as an absolute instant
  v_day_start := date_trunc('day', now() AT TIME ZONE 'Asia/Bangkok') AT TIME ZONE 'Asia/Bangkok';
  SELECT count(*) INTO v_count
    FROM public.redemptions r
   WHERE r.user_id = v_member AND r.deal_id = v_deal_id
     AND r.status IN ('verified','confirmed','manual_entry')
     AND r.created_at >= v_day_start;
  IF v_count >= v_limit THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'limit_reached');
  END IF;

  INSERT INTO public.redemptions(deal_id, user_id, poi_id, badge_id, value_desc, status)
    VALUES (v_deal_id, v_member, p_poi_id, v_won_badge, public.deal_value_desc(v_value), 'verified')
    RETURNING id INTO v_redemption;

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

-- Schedule the stale-redemption sweep every 15 min if pg_cron is available.
DO $$
BEGIN
  PERFORM cron.schedule('void-stale-redemptions', '*/15 * * * *',
                        'select public.void_stale_redemptions()');
EXCEPTION WHEN undefined_function OR undefined_table OR invalid_schema_name THEN
  RAISE NOTICE 'pg_cron not available; call void_stale_redemptions() from an external scheduler instead.';
END;
$$;
