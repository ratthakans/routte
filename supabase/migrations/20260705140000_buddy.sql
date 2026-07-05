-- =====================================================================
-- ROUTTE — Buddy: a lightweight "wave" between nomads in the same city.
-- No chat (kept intentionally light) — a wave just pings the other nomad.
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.waves (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  from_user  uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  to_user    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  city       text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_waves_to ON public.waves(to_user, created_at);
ALTER TABLE public.waves ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "See waves to/from me" ON public.waves;
CREATE POLICY "See waves to/from me" ON public.waves
  FOR SELECT TO authenticated USING (to_user = auth.uid() OR from_user = auth.uid());

-- city_presence now also returns the (opted-in) member's user_id so the app
-- can offer a wave. Visible members already chose to be seen.
CREATE OR REPLACE FUNCTION public.city_presence(p_city text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RETURN jsonb_build_object('count', 0, 'members', '[]'::jsonb); END IF;
  SELECT jsonb_build_object(
    'count', (SELECT count(*) FROM public.nomad_presence WHERE city = p_city AND visible),
    'members', (
      SELECT COALESCE(jsonb_agg(m), '[]'::jsonb) FROM (
        SELECT jsonb_build_object(
          'user_id', np.user_id,
          'is_me', np.user_id = auth.uid(),
          'name', COALESCE(p.display_name, 'Nomad'),
          'icons', (SELECT COALESCE(array_agg(b.icon), '{}')
                      FROM public.badges b WHERE b.id = ANY(public.effective_badges(np.user_id)))
        ) AS m
        FROM public.nomad_presence np
        LEFT JOIN public.profiles p ON p.user_id = np.user_id
        WHERE np.city = p_city AND np.visible
        ORDER BY np.updated_at DESC LIMIT 20
      ) s
    )
  ) INTO v;
  RETURN v;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.city_presence(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.city_presence(text) TO authenticated;

-- ---------- wave : ping another nomad ----------
CREATE OR REPLACE FUNCTION public.wave(p_to uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE v_name text; v_city text; v_allowed boolean;
BEGIN
  IF auth.uid() IS NULL THEN RETURN jsonb_build_object('ok', false, 'reason', 'unauthenticated'); END IF;
  IF p_to = auth.uid() THEN RETURN jsonb_build_object('ok', false, 'reason', 'self'); END IF;

  SELECT allowed INTO v_allowed FROM public.consume_rate_limit('wave:' || auth.uid()::text, 30, 3600);
  IF NOT v_allowed THEN RETURN jsonb_build_object('ok', false, 'reason', 'too_many'); END IF;

  SELECT display_name INTO v_name FROM public.profiles WHERE user_id = auth.uid();
  SELECT city INTO v_city FROM public.nomad_presence WHERE user_id = auth.uid();

  INSERT INTO public.waves(from_user, to_user, city) VALUES (auth.uid(), p_to, v_city);

  PERFORM net.http_post(
    url := 'https://hykhcatdsydtdhtgwrrb.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', 'rp_a7Fq2Lx9Zk3Nd8Ub'),
    body := jsonb_build_object('user_id', p_to, 'title', '👋 A nomad waved',
              'body', COALESCE(v_name, 'A nomad') || ' waved at you' || COALESCE(' in ' || v_city, ''))
  );
  RETURN jsonb_build_object('ok', true);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.wave(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wave(uuid) TO authenticated;
