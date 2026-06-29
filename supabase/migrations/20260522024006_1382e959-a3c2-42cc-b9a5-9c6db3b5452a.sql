
-- 1. user_taste_profile
CREATE TABLE public.user_taste_profile (
  user_id uuid PRIMARY KEY,
  top_interests text[] NOT NULL DEFAULT '{}',
  top_categories text[] NOT NULL DEFAULT '{}',
  top_moods text[] NOT NULL DEFAULT '{}',
  top_cities text[] NOT NULL DEFAULT '{}',
  avg_transport text,
  avg_daypart text,
  total_routes integer NOT NULL DEFAULT 0,
  verified_poi_ratio numeric NOT NULL DEFAULT 0,
  persona text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_taste_profile ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own taste profile"
  ON public.user_taste_profile FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Admins view all taste profiles"
  ON public.user_taste_profile FOR SELECT TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

-- inserts/updates done via service role from edge function; no direct user write policy needed

-- 2. poi_interactions
CREATE TABLE public.poi_interactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  poi_id text NOT NULL, -- text because can be 'db:<uuid>' or 'gp:<placeId>'
  action text NOT NULL CHECK (action IN ('viewed','picked','wishlisted','visited','skipped')),
  city text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_poi_interactions_user ON public.poi_interactions(user_id, created_at DESC);
CREATE INDEX idx_poi_interactions_poi ON public.poi_interactions(poi_id, action, created_at DESC);
CREATE INDEX idx_poi_interactions_city ON public.poi_interactions(city, created_at DESC);

ALTER TABLE public.poi_interactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own interactions"
  ON public.poi_interactions FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users insert own interactions"
  ON public.poi_interactions FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins view all interactions"
  ON public.poi_interactions FOR SELECT TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

-- 3. city_poi_trends materialized view
CREATE MATERIALIZED VIEW public.city_poi_trends AS
SELECT
  city,
  poi_id,
  COUNT(*) FILTER (WHERE action = 'picked' AND created_at > now() - interval '30 days') AS pick_count_30d,
  COUNT(*) FILTER (WHERE action = 'wishlisted' AND created_at > now() - interval '30 days') AS wishlist_count_30d,
  COUNT(*) FILTER (WHERE action = 'visited' AND created_at > now() - interval '30 days') AS visit_count_30d,
  COUNT(*) FILTER (WHERE action = 'viewed' AND created_at > now() - interval '30 days') AS view_count_30d,
  MAX(created_at) AS last_interaction_at
FROM public.poi_interactions
WHERE city IS NOT NULL
GROUP BY city, poi_id;

CREATE UNIQUE INDEX idx_city_poi_trends_unique ON public.city_poi_trends(city, poi_id);
CREATE INDEX idx_city_poi_trends_city ON public.city_poi_trends(city, pick_count_30d DESC);

-- Grant read on the materialized view (publicly readable trends)
GRANT SELECT ON public.city_poi_trends TO anon, authenticated;
