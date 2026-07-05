-- =====================================================================
-- ROUTTE Passport — gamification: earned achievements + level/XP.
-- Achievements are EARNED (free) from real activity: completed trips,
-- cities visited, perk stamps, communities joined, time-of-day trips.
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.achievements (
  code        text PRIMARY KEY,
  name        text NOT NULL,
  icon        text NOT NULL,
  description text,
  category    text NOT NULL CHECK (category IN ('trips','cities','stamps','community','daypart')),
  threshold   int NOT NULL DEFAULT 1,
  param       text,            -- for daypart: 'morning' | 'evening'
  xp          int NOT NULL DEFAULT 20,
  sort        int NOT NULL DEFAULT 0
);
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Achievements readable" ON public.achievements;
CREATE POLICY "Achievements readable" ON public.achievements FOR SELECT TO authenticated USING (true);

CREATE TABLE IF NOT EXISTS public.user_achievements (
  user_id   uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  code      text NOT NULL REFERENCES public.achievements(code) ON DELETE CASCADE,
  earned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, code)
);
ALTER TABLE public.user_achievements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Own achievements" ON public.user_achievements;
CREATE POLICY "Own achievements" ON public.user_achievements FOR SELECT TO authenticated USING (user_id = auth.uid());

INSERT INTO public.achievements (code, name, icon, description, category, threshold, param, xp, sort) VALUES
  ('first_trip', 'First Steps',       '🎒', 'Complete your first ROUTTE',        'trips',     1,  NULL, 20, 1),
  ('trips_5',    'Getaway Regular',    '🧳', 'Complete 5 trips',                  'trips',     5,  NULL, 40, 2),
  ('trips_10',   'Seasoned Traveler',  '✈️', 'Complete 10 trips',                 'trips',     10, NULL, 80, 3),
  ('cities_2',   'Explorer',           '🗺️', 'Visit 2 cities',                    'cities',    2,  NULL, 30, 4),
  ('cities_5',   'City Hopper',        '🌏', 'Visit 5 cities',                    'cities',    5,  NULL, 60, 5),
  ('cities_10',  'Globetrotter',       '🌍', 'Visit 10 cities',                   'cities',    10, NULL, 120, 6),
  ('first_stamp','First Perk',         '🎟️', 'Redeem your first partner perk',    'stamps',    1,  NULL, 20, 7),
  ('stamps_5',   'Perk Hunter',        '💰', 'Redeem 5 perks',                    'stamps',    5,  NULL, 40, 8),
  ('stamps_25',  'Deal Master',        '👑', 'Redeem 25 perks',                   'stamps',    25, NULL, 120, 9),
  ('joiner',     'Joiner',             '🤝', 'Join a community',                  'community', 1,  NULL, 20, 10),
  ('sunrise',    'Sunrise Chaser',     '🌅', 'Finish a morning trip',             'daypart',   1,  'morning', 25, 11),
  ('night_owl',  'Night Owl',          '🌙', 'Finish an evening trip',            'daypart',   1,  'evening', 25, 12)
ON CONFLICT (code) DO NOTHING;

-- ---------- award_achievements: grant any newly-earned, return them ----------
CREATE OR REPLACE FUNCTION public.award_achievements()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  v_trips int; v_cities int; v_stamps int; v_comm int;
  a record; met boolean; newly jsonb := '[]'::jsonb;
BEGIN
  IF uid IS NULL THEN RETURN newly; END IF;

  SELECT count(*) INTO v_trips FROM public.saved_routes WHERE user_id = uid AND completed_at IS NOT NULL;
  SELECT count(*) INTO v_stamps FROM public.redemptions WHERE user_id = uid AND status IN ('confirmed','verified');
  SELECT count(*) INTO v_comm FROM public.user_badges ub JOIN public.badges b ON b.id = ub.badge_id AND b.source = 'community' WHERE ub.user_id = uid;
  SELECT count(DISTINCT c) INTO v_cities FROM (
    SELECT lower(trim(city)) c FROM public.saved_routes WHERE user_id = uid AND completed_at IS NOT NULL AND city IS NOT NULL
    UNION
    SELECT lower(trim(p.city)) FROM public.redemptions r JOIN public.pois p ON p.id = r.poi_id
      WHERE r.user_id = uid AND r.status IN ('confirmed','verified') AND p.city IS NOT NULL
  ) t;

  FOR a IN SELECT * FROM public.achievements WHERE code NOT IN (SELECT code FROM public.user_achievements WHERE user_id = uid) LOOP
    met := CASE a.category
      WHEN 'trips'     THEN v_trips  >= a.threshold
      WHEN 'stamps'    THEN v_stamps >= a.threshold
      WHEN 'community' THEN v_comm   >= a.threshold
      WHEN 'cities'    THEN v_cities >= a.threshold
      WHEN 'daypart'   THEN EXISTS (SELECT 1 FROM public.saved_routes WHERE user_id = uid AND completed_at IS NOT NULL AND lower(daypart) = a.param)
      ELSE false END;
    IF met THEN
      INSERT INTO public.user_achievements(user_id, code) VALUES (uid, a.code) ON CONFLICT DO NOTHING;
      newly := newly || jsonb_build_object('code', a.code, 'name', a.name, 'icon', a.icon, 'xp', a.xp);
    END IF;
  END LOOP;

  RETURN newly;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.award_achievements() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.award_achievements() TO authenticated;

-- ---------- passport_progress: level, xp, stats, all achievements ----------
CREATE OR REPLACE FUNCTION public.passport_progress()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  v_trips int; v_cities int; v_stamps int; v_xp int; v_level int;
BEGIN
  IF uid IS NULL THEN RETURN jsonb_build_object('level', 1, 'xp', 0); END IF;

  SELECT count(*) INTO v_trips FROM public.saved_routes WHERE user_id = uid AND completed_at IS NOT NULL;
  SELECT count(*) INTO v_stamps FROM public.redemptions WHERE user_id = uid AND status IN ('confirmed','verified');
  SELECT count(DISTINCT c) INTO v_cities FROM (
    SELECT lower(trim(city)) c FROM public.saved_routes WHERE user_id = uid AND completed_at IS NOT NULL AND city IS NOT NULL
    UNION
    SELECT lower(trim(p.city)) FROM public.redemptions r JOIN public.pois p ON p.id = r.poi_id
      WHERE r.user_id = uid AND r.status IN ('confirmed','verified') AND p.city IS NOT NULL
  ) t;

  SELECT COALESCE(sum(a.xp), 0) INTO v_xp FROM public.user_achievements ua JOIN public.achievements a ON a.code = ua.code WHERE ua.user_id = uid;
  v_xp := v_xp + v_trips * 15 + v_stamps * 10;
  v_level := floor(v_xp / 100.0)::int + 1;

  RETURN jsonb_build_object(
    'level', v_level, 'xp', v_xp,
    'level_min', (v_level - 1) * 100, 'level_max', v_level * 100,
    'trips', v_trips, 'cities', v_cities, 'stamps', v_stamps,
    'achievements', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'code', a.code, 'name', a.name, 'icon', a.icon, 'description', a.description,
        'earned', ua.user_id IS NOT NULL) ORDER BY a.sort), '[]'::jsonb)
      FROM public.achievements a
      LEFT JOIN public.user_achievements ua ON ua.code = a.code AND ua.user_id = uid
    )
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.passport_progress() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.passport_progress() TO authenticated;
