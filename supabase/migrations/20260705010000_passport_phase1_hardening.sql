-- =====================================================================
-- ROUTTE Passport — Phase 1 hardening (W5)
--   * rate-limit verify_redemption / confirm_redemption
--   * auto-void stale 'verified' rows (never confirmed) so they don't
--     block a member's daily limit forever
--   * admin analytics: redemption overview + fraud/anomaly view
-- Re-creates two RPCs from 20260705000000 with the extra guards; adds
-- three new functions. Safe to run after the base migration.
-- =====================================================================

-- ---------- void_stale_redemptions : sweep verified-but-never-confirmed ----------
-- Intended for a scheduled job (pg_cron) AND called opportunistically below.
CREATE OR REPLACE FUNCTION public.void_stale_redemptions()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
  UPDATE public.redemptions
     SET status = 'voided'
   WHERE status = 'verified' AND created_at < now() - interval '15 minutes';
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.void_stale_redemptions() FROM PUBLIC, anon;

-- ---------- verify_redemption : + rate limit + auto-void the member's stale rows ----------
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
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'unauthenticated');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.pois WHERE id = p_poi_id AND claimed_by = auth.uid()) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_your_venue');
  END IF;

  -- rate limit the scanning device (staff)
  SELECT allowed INTO v_allowed
    FROM public.consume_rate_limit('verify:' || auth.uid()::text, 60, 60);
  IF NOT v_allowed THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'rate_limited');
  END IF;

  -- 1 · atomically claim the token (kills replay R1 + double-scan R2)
  UPDATE public.redemption_tokens
     SET used_at = now()
   WHERE id = p_token AND used_at IS NULL AND expires_at > now()
   RETURNING user_id INTO v_member;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'expired_or_used');
  END IF;

  -- void this member's stale verified rows so they don't wrongly block the limit
  UPDATE public.redemptions
     SET status = 'voided'
   WHERE user_id = v_member AND status = 'verified'
     AND created_at < now() - interval '15 minutes';

  -- 2 · resolve badges
  v_badges := public.effective_badges(v_member);

  -- 3 · best eligible deal at this venue (override else base)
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

  -- 4 · daily limit
  SELECT count(*) INTO v_count
    FROM public.redemptions r
   WHERE r.user_id = v_member AND r.deal_id = v_deal_id
     AND r.status IN ('verified','confirmed','manual_entry')
     AND r.created_at >= date_trunc('day', now());
  IF v_count >= v_limit THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'limit_reached');
  END IF;

  -- 5 · write pending redemption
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
REVOKE EXECUTE ON FUNCTION public.verify_redemption(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_redemption(uuid, uuid) TO authenticated;

-- ---------- confirm_redemption : + rate limit ----------
CREATE OR REPLACE FUNCTION public.confirm_redemption(p_redemption_id uuid, p_amount numeric DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_poi uuid; v_status text; v_allowed boolean;
BEGIN
  SELECT allowed INTO v_allowed
    FROM public.consume_rate_limit('confirm:' || COALESCE(auth.uid()::text, 'anon'), 60, 60);
  IF NOT v_allowed THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'rate_limited');
  END IF;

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

-- ---------- estimate saved from a redemption's text value + amount ----------
CREATE OR REPLACE FUNCTION public.redemption_saved(value_desc text, amount numeric)
RETURNS numeric LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN amount IS NULL OR amount <= 0 THEN 0
    WHEN value_desc ~ '%' THEN round(amount * (substring(value_desc from '([0-9]+(\.[0-9]+)?)')::numeric / 100))
    WHEN value_desc ILIKE 'Free%' THEN round(amount)
    ELSE 0
  END;
$$;

-- ---------- admin_redemption_overview ----------
CREATE OR REPLACE FUNCTION public.admin_redemption_overview(_days integer DEFAULT 30)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v jsonb;
BEGIN
  IF NOT has_role(auth.uid(), 'admin'::app_role) THEN
    RETURN jsonb_build_object('error', 'forbidden');
  END IF;

  SELECT jsonb_build_object(
    'scans',     count(*),
    'confirmed', count(*) FILTER (WHERE status = 'confirmed'),
    'members',   count(DISTINCT user_id),
    'venues',    count(DISTINCT poi_id),
    'est_saved', COALESCE(sum(public.redemption_saved(value_desc, amount))
                          FILTER (WHERE status = 'confirmed'), 0),
    'daily', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('d', d, 'confirmed', c) ORDER BY d), '[]'::jsonb)
      FROM (
        SELECT date_trunc('day', created_at)::date AS d,
               count(*) FILTER (WHERE status = 'confirmed') AS c
        FROM public.redemptions
        WHERE created_at >= now() - make_interval(days => _days)
        GROUP BY 1
      ) t
    )
  ) INTO v
  FROM public.redemptions
  WHERE created_at >= now() - make_interval(days => _days);

  RETURN v;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_redemption_overview(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_redemption_overview(integer) TO authenticated;

-- ---------- admin_redemption_anomalies : simple fraud signals ----------
CREATE OR REPLACE FUNCTION public.admin_redemption_anomalies(_hours integer DEFAULT 24)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v jsonb;
BEGIN
  IF NOT has_role(auth.uid(), 'admin'::app_role) THEN
    RETURN jsonb_build_object('error', 'forbidden');
  END IF;

  SELECT jsonb_build_object(
    'repeat_members', (
      SELECT COALESCE(jsonb_agg(x ORDER BY (x->>'n')::int DESC), '[]'::jsonb) FROM (
        SELECT jsonb_build_object('poi_id', r.poi_id, 'venue', p.name,
                                  'user_id', r.user_id, 'n', count(*)) AS x
        FROM public.redemptions r LEFT JOIN public.pois p ON p.id = r.poi_id
        WHERE r.created_at >= now() - make_interval(hours => _hours)
          AND r.status IN ('confirmed','verified')
        GROUP BY r.poi_id, p.name, r.user_id
        HAVING count(*) >= 3
        LIMIT 50
      ) s
    ),
    'venue_spikes', (
      SELECT COALESCE(jsonb_agg(x ORDER BY (x->>'n')::int DESC), '[]'::jsonb) FROM (
        SELECT jsonb_build_object('poi_id', r.poi_id, 'venue', p.name, 'n', count(*)) AS x
        FROM public.redemptions r LEFT JOIN public.pois p ON p.id = r.poi_id
        WHERE r.created_at >= now() - make_interval(hours => _hours)
          AND r.status IN ('confirmed','verified')
        GROUP BY r.poi_id, p.name
        HAVING count(*) >= 20
        LIMIT 50
      ) s
    )
  ) INTO v;

  RETURN v;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_redemption_anomalies(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_redemption_anomalies(integer) TO authenticated;
