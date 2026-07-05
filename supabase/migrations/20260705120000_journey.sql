-- =====================================================================
-- ROUTTE — Journey: the story a nomad carries from city to city.
-- Track each "base stint" (a stay in a city) so the passport can show a
-- timeline: cities in order, days based, stamps collected per city.
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.base_stints (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  city       text NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at   timestamptz            -- null = current base
);
CREATE INDEX IF NOT EXISTS idx_base_stints_user ON public.base_stints(user_id, started_at);
CREATE UNIQUE INDEX IF NOT EXISTS uq_base_stints_open ON public.base_stints(user_id) WHERE ended_at IS NULL;
ALTER TABLE public.base_stints ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Own stints" ON public.base_stints;
CREATE POLICY "Own stints" ON public.base_stints
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR has_role(auth.uid(), 'admin'::app_role));

-- backfill an open stint from each current presence row (if none exists)
INSERT INTO public.base_stints (user_id, city, started_at)
SELECT np.user_id, np.city, np.updated_at
FROM public.nomad_presence np
WHERE NOT EXISTS (SELECT 1 FROM public.base_stints bs WHERE bs.user_id = np.user_id AND bs.ended_at IS NULL);

-- set_base now also records the journey: close the old stint + open a new one
-- when the city changes.
CREATE OR REPLACE FUNCTION public.set_base(p_city text, p_until date DEFAULT NULL, p_visible boolean DEFAULT true)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_open_city text;
BEGIN
  IF auth.uid() IS NULL THEN RETURN jsonb_build_object('ok', false, 'reason', 'unauthenticated'); END IF;
  IF p_city IS NULL OR length(trim(p_city)) = 0 THEN RETURN jsonb_build_object('ok', false, 'reason', 'no_city'); END IF;
  p_city := trim(p_city);

  SELECT city INTO v_open_city FROM public.base_stints WHERE user_id = auth.uid() AND ended_at IS NULL;
  IF v_open_city IS DISTINCT FROM p_city THEN
    UPDATE public.base_stints SET ended_at = now() WHERE user_id = auth.uid() AND ended_at IS NULL;
    INSERT INTO public.base_stints(user_id, city, started_at) VALUES (auth.uid(), p_city, now());
  END IF;

  INSERT INTO public.nomad_presence(user_id, city, base_until, visible, updated_at)
    VALUES (auth.uid(), p_city, p_until, p_visible, now())
    ON CONFLICT (user_id) DO UPDATE
      SET city = EXCLUDED.city, base_until = EXCLUDED.base_until, visible = EXCLUDED.visible, updated_at = now();

  RETURN jsonb_build_object('ok', true);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.set_base(text, date, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_base(text, date, boolean) TO authenticated;
