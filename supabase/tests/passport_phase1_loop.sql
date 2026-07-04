-- =====================================================================
-- ROUTTE Passport — Phase 1 loop test  (W1 gate)
--
-- HOW TO RUN
--   Paste into the Supabase SQL editor AFTER applying
--   20260705000000_passport_phase1.sql.
--   The whole script runs in one transaction and ROLLS BACK at the end,
--   so it leaves NO fixtures behind. A failing assertion raises an
--   exception (and the tx rolls back anyway).
--
-- WHAT IT PROVES
--   mint token  →  merchant verify (15% off)  →  replay blocked
--   →  daily-limit blocked  →  confirm succeeds
-- =====================================================================

BEGIN;

DO $$
DECLARE
  v_member   uuid := gen_random_uuid();
  v_merchant uuid := gen_random_uuid();
  v_poi      uuid := gen_random_uuid();
  v_deal     uuid;
  v_res      jsonb;
  v_token    uuid;
  v_token2   uuid;
  v_redeem   uuid;
BEGIN
  -- ---- fixtures (running as postgres: bypasses RLS) ----
  INSERT INTO auth.users (instance_id, id, aud, role, email, created_at, updated_at)
  VALUES
    ('00000000-0000-0000-0000-000000000000', v_member,   'authenticated','authenticated','member@test.local',   now(), now()),
    ('00000000-0000-0000-0000-000000000000', v_merchant, 'authenticated','authenticated','merchant@test.local', now(), now());

  -- profiles/subscriptions may be auto-created by triggers on the auth.users
  -- insert, so upsert rather than insert.
  INSERT INTO public.profiles (user_id, display_name) VALUES (v_member, 'Mai')
    ON CONFLICT (user_id) DO UPDATE SET display_name = 'Mai';
  INSERT INTO public.user_subscriptions (user_id, tier, status) VALUES (v_member, 'nomad', 'active')
    ON CONFLICT (user_id) DO UPDATE SET tier = 'nomad', status = 'active';

  -- POI owned by the merchant (this is the whole "merchant identity")
  INSERT INTO public.pois (id, name, type, city, lat, lng, is_active, claimed_by, verified)
  VALUES (v_poi, 'Roast Lab (test)', 'commercial'::public.poi_type,
          'Chiang Mai', 18.7883, 98.9853, true, v_merchant, true);

  -- a published 15%-off deal, any member
  INSERT INTO public.deals (poi_id, created_by, title, kind, base_value, status, limit_per_day)
  VALUES (v_poi, v_merchant, 'Member 15% off', 'percent', '{"pct":15}'::jsonb, 'published', 1)
  RETURNING id INTO v_deal;

  -- ================= 1 · member mints a token =================
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', v_member::text, 'role','authenticated')::text, true);
  v_res := public.issue_redemption_token();
  IF (v_res->>'ok') <> 'true' THEN RAISE EXCEPTION 'mint failed: %', v_res; END IF;
  v_token := (v_res->>'token')::uuid;
  RAISE NOTICE '1 ✓ token minted %', v_token;

  -- ================= 2 · merchant verifies =================
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', v_merchant::text, 'role','authenticated')::text, true);
  v_res := public.verify_redemption(v_token, v_poi);
  IF (v_res->>'ok') <> 'true' THEN RAISE EXCEPTION '2 verify failed: %', v_res; END IF;
  IF (v_res->>'value_desc') <> '15% off' THEN RAISE EXCEPTION '2 wrong value: %', v_res; END IF;
  IF (v_res->>'member_name') <> 'Mai' THEN RAISE EXCEPTION '2 wrong name: %', v_res; END IF;
  v_redeem := (v_res->>'redemption_id')::uuid;
  RAISE NOTICE '2 ✓ verified: % for %  (tier %)',
    v_res->>'value_desc', v_res->>'member_name', v_res->>'tier';

  -- ================= 3 · replay same token → blocked =================
  v_res := public.verify_redemption(v_token, v_poi);
  IF (v_res->>'reason') <> 'expired_or_used' THEN
    RAISE EXCEPTION '3 replay NOT blocked: %', v_res;
  END IF;
  RAISE NOTICE '3 ✓ replay blocked (%)', v_res->>'reason';

  -- ================= 4 · fresh token, but daily limit hit =================
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', v_member::text, 'role','authenticated')::text, true);
  v_token2 := (public.issue_redemption_token()->>'token')::uuid;

  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', v_merchant::text, 'role','authenticated')::text, true);
  v_res := public.verify_redemption(v_token2, v_poi);
  IF (v_res->>'reason') <> 'limit_reached' THEN
    RAISE EXCEPTION '4 limit NOT enforced: %', v_res;
  END IF;
  RAISE NOTICE '4 ✓ daily limit enforced (%)', v_res->>'reason';

  -- ================= 5 · confirm the first redemption =================
  v_res := public.confirm_redemption(v_redeem, 120);
  IF (v_res->>'ok') <> 'true' THEN RAISE EXCEPTION '5 confirm failed: %', v_res; END IF;
  RAISE NOTICE '5 ✓ confirmed redemption %', v_redeem;

  -- ================= 6 · a stranger cannot verify at this venue =========
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', v_member::text, 'role','authenticated')::text, true);
  v_res := public.verify_redemption(gen_random_uuid(), v_poi);
  IF (v_res->>'reason') <> 'not_your_venue' THEN
    RAISE EXCEPTION '6 venue guard failed: %', v_res;
  END IF;
  RAISE NOTICE '6 ✓ non-owner blocked from verifying (%)', v_res->>'reason';

  RAISE NOTICE '=========================================';
  RAISE NOTICE 'ALL PASSED — scan → verify → record loop OK';
  RAISE NOTICE '=========================================';
END $$;

ROLLBACK;
