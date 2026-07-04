-- =====================================================================
-- ROUTTE Passport — Phase 2: referrals (invite friends)
--   * each user gets a short referral code (lazy-created)
--   * record_referral(code) links a new member to their referrer
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.referral_codes (
  user_id    uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  code       text UNIQUE NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.referral_codes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Own referral code" ON public.referral_codes;
CREATE POLICY "Own referral code" ON public.referral_codes
  FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE TABLE IF NOT EXISTS public.referrals (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  referred_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,  -- referred once
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_referrals_referrer ON public.referrals(referrer_id);
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "See my referrals" ON public.referrals;
CREATE POLICY "See my referrals" ON public.referrals
  FOR SELECT TO authenticated USING (referrer_id = auth.uid());

-- ---------- my_referral : lazily mint a code + return join count ----------
CREATE OR REPLACE FUNCTION public.my_referral()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_code text; v_count int;
BEGIN
  IF auth.uid() IS NULL THEN RETURN jsonb_build_object('ok', false, 'reason', 'unauthenticated'); END IF;

  SELECT code INTO v_code FROM public.referral_codes WHERE user_id = auth.uid();
  IF v_code IS NULL THEN
    -- generate a short, unique, unambiguous code
    LOOP
      v_code := upper(substring(translate(encode(gen_random_bytes(6), 'base64'), '+/=IO01l', 'XYZABC79') for 6));
      EXIT WHEN NOT EXISTS (SELECT 1 FROM public.referral_codes WHERE code = v_code);
    END LOOP;
    INSERT INTO public.referral_codes(user_id, code) VALUES (auth.uid(), v_code)
      ON CONFLICT (user_id) DO NOTHING;
    SELECT code INTO v_code FROM public.referral_codes WHERE user_id = auth.uid();
  END IF;

  SELECT count(*) INTO v_count FROM public.referrals WHERE referrer_id = auth.uid();
  RETURN jsonb_build_object('ok', true, 'code', v_code, 'count', v_count);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.my_referral() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_referral() TO authenticated;

-- ---------- record_referral : link a new member to their referrer ----------
CREATE OR REPLACE FUNCTION public.record_referral(p_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_ref uuid;
BEGIN
  IF auth.uid() IS NULL THEN RETURN jsonb_build_object('ok', false, 'reason', 'unauthenticated'); END IF;
  IF p_code IS NULL OR length(trim(p_code)) = 0 THEN RETURN jsonb_build_object('ok', false, 'reason', 'no_code'); END IF;

  SELECT user_id INTO v_ref FROM public.referral_codes WHERE code = upper(trim(p_code));
  IF v_ref IS NULL OR v_ref = auth.uid() THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid');
  END IF;

  INSERT INTO public.referrals(referrer_id, referred_id)
    VALUES (v_ref, auth.uid())
    ON CONFLICT (referred_id) DO NOTHING;

  RETURN jsonb_build_object('ok', true);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.record_referral(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_referral(text) TO authenticated;
