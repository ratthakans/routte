-- Backend consistency pass (2026-09-26): money, perks, security, dead features.
--
-- 1. Perks: free members redeem one perk a calendar month (Bangkok), Pro is
--    unlimited — as the plan screen and routte.to promise. Tier now respects
--    expires_at everywhere through member_tier().
-- 2. Security: internal jobs and the paid data product's raw compute were
--    executable by anyone, logged out included — _market_intelligence_compute
--    returned city intelligence with k-anonymity 1. They are service-only now.
-- 3. Dead features (Communities, Events, nomad presence/"waves", work spots,
--    concierge, city intel, photo uploads, UGC reports/blocks): functions
--    dropped; tables moved to the non-API schema "archive" — nothing deleted,
--    and "alter table archive.x set schema public" brings one back.
--
-- Money needs no SQL: request-charge no longer applies a member discount, so
-- a venue gives up exactly Routte's 10% on a bill paid through the app.

create or replace function public.member_tier(p_user uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select case when us.status = 'active' and us.tier = 'pro'
                 and (us.expires_at is null or us.expires_at > now())
                then 'pro' end
      from public.user_subscriptions us where us.user_id = p_user), 'free');
$$;
revoke all on function public.member_tier(uuid) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.verify_redemption(p_token uuid, p_poi_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  v_month_start timestamptz;
  v_month_count int;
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

  -- Free members redeem one perk a calendar month (Bangkok), across all
  -- venues; Pro is unlimited. The plan screen and routte.to have promised
  -- this all along — nothing enforced it.
  IF public.member_tier(v_member) = 'free' THEN
    v_month_start := date_trunc('month', now() AT TIME ZONE 'Asia/Bangkok') AT TIME ZONE 'Asia/Bangkok';
    SELECT count(*) INTO v_month_count
      FROM public.redemptions r
     WHERE r.user_id = v_member
       AND r.status IN ('verified','confirmed','manual_entry')
       AND r.created_at >= v_month_start;
    IF v_month_count >= 1 THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'monthly_limit');
    END IF;
  END IF;

  INSERT INTO public.redemptions(deal_id, user_id, poi_id, badge_id, value_desc, status)
    VALUES (v_deal_id, v_member, p_poi_id, v_won_badge, public.deal_value_desc(v_value), 'verified')
    RETURNING id INTO v_redemption;

  SELECT display_name INTO v_name FROM public.profiles WHERE user_id = v_member;
  v_tier := public.member_tier(v_member);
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
$function$;

-- Internal only: cron and edge functions run as the service role.
revoke all on function public._market_intelligence_compute(integer, integer) from public, anon, authenticated;
revoke all on function public.snapshot_market_report(integer) from public, anon, authenticated;
revoke all on function public.increment_route_cache_hit(text) from public, anon, authenticated;
revoke all on function public.void_stale_redemptions() from public, anon, authenticated;
revoke all on function public.refresh_hot_route_cache() from public, anon, authenticated;
revoke all on function public.refresh_poi_quality() from public, anon, authenticated;
revoke all on function public.refresh_city_poi_trends() from public, anon, authenticated;

-- Dead features: functions.
drop function if exists public.leave_community(uuid);
drop function if exists public.cancel_rsvp(uuid);
drop function if exists public.set_base(text, date, boolean);
drop function if exists public.city_presence(text);
drop function if exists public.wave(uuid);
drop function if exists public.community_member_count(uuid);
drop function if exists public.join_community(uuid, text);
drop function if exists public.community_favorite_pois(uuid, text, integer);
drop function if exists public.event_going_counts();
drop function if exists public.rsvp_event(uuid);
drop function if exists public.grant_event_ticket(uuid, uuid, text);
-- is_community_admin stays: the archived tables' policies still use it.
revoke all on function public.is_community_admin(uuid) from public, anon, authenticated;
drop function if exists public.corporate_seats_used(uuid);
drop function if exists public.get_recent_public_routes(integer);
drop function if exists public.bump_vibe_perf(text, text, text, integer, integer);
drop function if exists public.get_routes_today_count();

-- Dead features: tables, kept in a schema the API does not expose.
create schema if not exists archive;
revoke all on schema archive from public, anon, authenticated;
alter table if exists public.communities set schema archive;
alter table if exists public.community_admins set schema archive;
alter table if exists public.corporate_accounts set schema archive;
alter table if exists public.events set schema archive;
alter table if exists public.event_rsvps set schema archive;
alter table if exists public.nomad_presence set schema archive;
alter table if exists public.waves set schema archive;
alter table if exists public.base_stints set schema archive;
alter table if exists public.work_spots set schema archive;
alter table if exists public.city_intel set schema archive;
alter table if exists public.concierge_messages set schema archive;
alter table if exists public.poi_photos set schema archive;
alter table if exists public.pos_payment_method_clones set schema archive;
alter table if exists public.content_reports set schema archive;
alter table if exists public.user_blocks set schema archive;
