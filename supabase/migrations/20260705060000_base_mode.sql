-- =====================================================================
-- ROUTTE Passport — Phase 2: Base Mode + city presence ("Nomads here")
--   * a nomad sets which city they're basing in (+ until when, + visible)
--   * city_presence(city) → how many opted-in nomads are here + a sample
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.nomad_presence (
  user_id    uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  city       text NOT NULL,
  base_until date,
  visible    boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_presence_city ON public.nomad_presence(city) WHERE visible;
ALTER TABLE public.nomad_presence ENABLE ROW LEVEL SECURITY;

-- read: opted-in presence to everyone (for the "who's here" count), own always
DROP POLICY IF EXISTS "Presence readable" ON public.nomad_presence;
CREATE POLICY "Presence readable" ON public.nomad_presence
  FOR SELECT TO authenticated
  USING (visible OR user_id = auth.uid() OR has_role(auth.uid(), 'admin'::app_role));

-- ---------- set_base : upsert my base city ----------
CREATE OR REPLACE FUNCTION public.set_base(p_city text, p_until date DEFAULT NULL, p_visible boolean DEFAULT true)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN jsonb_build_object('ok', false, 'reason', 'unauthenticated'); END IF;
  IF p_city IS NULL OR length(trim(p_city)) = 0 THEN RETURN jsonb_build_object('ok', false, 'reason', 'no_city'); END IF;

  INSERT INTO public.nomad_presence(user_id, city, base_until, visible, updated_at)
    VALUES (auth.uid(), trim(p_city), p_until, p_visible, now())
    ON CONFLICT (user_id) DO UPDATE
      SET city = EXCLUDED.city, base_until = EXCLUDED.base_until,
          visible = EXCLUDED.visible, updated_at = now();

  RETURN jsonb_build_object('ok', true);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.set_base(text, date, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_base(text, date, boolean) TO authenticated;

-- ---------- city_presence : count + a sample of opted-in nomads ----------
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
          'name', COALESCE(p.display_name, 'Nomad'),
          'icons', (SELECT COALESCE(array_agg(b.icon), '{}')
                      FROM public.badges b WHERE b.id = ANY(public.effective_badges(np.user_id)))
        ) AS m
        FROM public.nomad_presence np
        LEFT JOIN public.profiles p ON p.user_id = np.user_id
        WHERE np.city = p_city AND np.visible
        ORDER BY np.updated_at DESC
        LIMIT 12
      ) s
    )
  ) INTO v;

  RETURN v;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.city_presence(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.city_presence(text) TO authenticated;
