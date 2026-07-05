-- =====================================================================
-- ROUTTE — push notifications: device tokens + auto-notify on redemption
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.device_tokens (
  token      text PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  platform   text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_device_tokens_user ON public.device_tokens(user_id);
ALTER TABLE public.device_tokens ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Own device tokens" ON public.device_tokens;
CREATE POLICY "Own device tokens" ON public.device_tokens
  FOR SELECT TO authenticated USING (user_id = auth.uid());

-- register / refresh this device's push token
CREATE OR REPLACE FUNCTION public.register_push_token(p_token text, p_platform text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR p_token IS NULL THEN
    RETURN jsonb_build_object('ok', false);
  END IF;
  INSERT INTO public.device_tokens(token, user_id, platform, updated_at)
    VALUES (p_token, auth.uid(), p_platform, now())
    ON CONFLICT (token) DO UPDATE SET user_id = EXCLUDED.user_id, platform = EXCLUDED.platform, updated_at = now();
  RETURN jsonb_build_object('ok', true);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.register_push_token(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_push_token(text, text) TO authenticated;

-- ---------- auto-notify the member when a redemption is confirmed ----------
CREATE EXTENSION IF NOT EXISTS pg_net;

CREATE OR REPLACE FUNCTION public.notify_redemption_confirmed()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE v_saved numeric; v_venue text; v_body text;
BEGIN
  IF NEW.status = 'confirmed' AND (OLD.status IS DISTINCT FROM 'confirmed') AND NEW.user_id IS NOT NULL THEN
    SELECT name INTO v_venue FROM public.pois WHERE id = NEW.poi_id;
    v_saved := public.redemption_saved(NEW.value_desc, NEW.amount);
    v_body := CASE WHEN v_saved > 0
      THEN 'You saved ฿' || v_saved || ' at ' || COALESCE(v_venue, 'a venue') || ' · +1 stamp'
      ELSE 'Redeemed at ' || COALESCE(v_venue, 'a venue') || ' · +1 stamp' END;
    PERFORM net.http_post(
      url := 'https://hykhcatdsydtdhtgwrrb.supabase.co/functions/v1/send-push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', 'rp_a7Fq2Lx9Zk3Nd8Ub'),
      body := jsonb_build_object('user_id', NEW.user_id, 'title', 'Perk redeemed 🎟️', 'body', v_body)
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_redemption ON public.redemptions;
CREATE TRIGGER trg_notify_redemption
  AFTER UPDATE ON public.redemptions
  FOR EACH ROW EXECUTE FUNCTION public.notify_redemption_confirmed();
