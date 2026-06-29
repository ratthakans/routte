
-- ============== A1/A2: Feedback tables ==============
CREATE TABLE public.trip_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  route_id text NOT NULL,
  city text,
  persona text,
  overall_rating smallint NOT NULL CHECK (overall_rating BETWEEN 1 AND 5),
  sentiment text,
  surprised_stop_id text,
  pace_feedback text,
  free_text text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.trip_feedback ENABLE ROW LEVEL SECURITY;
CREATE POLICY "users insert own trip feedback" ON public.trip_feedback FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "users view own trip feedback" ON public.trip_feedback FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "admins view all trip feedback" ON public.trip_feedback FOR SELECT TO authenticated USING (has_role(auth.uid(),'admin'));

CREATE TABLE public.stop_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  route_id text NOT NULL,
  stop_id text NOT NULL,
  poi_id text,
  poi_name text,
  rating smallint CHECK (rating BETWEEN 1 AND 5),
  visited boolean NOT NULL DEFAULT true,
  skipped_reason text,
  actual_dwell_minutes integer,
  tags text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.stop_feedback ENABLE ROW LEVEL SECURITY;
CREATE POLICY "users insert own stop feedback" ON public.stop_feedback FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "users view own stop feedback" ON public.stop_feedback FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "public view stop ratings" ON public.stop_feedback FOR SELECT TO anon, authenticated USING (true);

-- ============== C1: Route cache ==============
CREATE TABLE public.route_cache (
  cache_key text PRIMARY KEY,
  payload jsonb NOT NULL,
  city text,
  hit_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '12 hours')
);
ALTER TABLE public.route_cache ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admins manage route cache" ON public.route_cache FOR ALL TO authenticated USING (has_role(auth.uid(),'admin')) WITH CHECK (has_role(auth.uid(),'admin'));
CREATE INDEX idx_route_cache_expires ON public.route_cache(expires_at);

-- ============== B3: Vibe performance ==============
CREATE TABLE public.vibe_performance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  persona text NOT NULL DEFAULT 'unknown',
  daypart text NOT NULL,
  vibe_type text NOT NULL,
  impressions integer NOT NULL DEFAULT 0,
  taps integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(persona, daypart, vibe_type)
);
ALTER TABLE public.vibe_performance ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read vibe performance" ON public.vibe_performance FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "admins write vibe performance" ON public.vibe_performance FOR ALL TO authenticated USING (has_role(auth.uid(),'admin')) WITH CHECK (has_role(auth.uid(),'admin'));

-- ============== B1: Persona enhancements ==============
ALTER TABLE public.user_taste_profile
  ADD COLUMN IF NOT EXISTS confidence numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS disliked_categories text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS pace text,
  ADD COLUMN IF NOT EXISTS peak_hours text[] NOT NULL DEFAULT '{}';

-- ============== B4: Exemplar routes ==============
ALTER TABLE public.saved_routes
  ADD COLUMN IF NOT EXISTS is_exemplar boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS quality_score numeric;

-- ============== B2: Dynamic POI quality (materialized view) ==============
CREATE MATERIALIZED VIEW public.poi_quality AS
WITH base AS (
  SELECT
    p.id AS poi_id,
    p.name,
    p.city,
    p.verified,
    p.claimed_by IS NOT NULL AS claimed,
    COALESCE(p.rating, 0) AS rating_raw,
    p.reviews,
    p.photo_url IS NOT NULL OR p.cover_photo_url IS NOT NULL AS has_photo
  FROM public.pois p
  WHERE p.is_active = true
),
review_stats AS (
  SELECT
    r.poi_key,
    AVG(r.rating)::numeric AS avg_review,
    COUNT(*)::int AS review_count,
    MAX(r.created_at) AS last_review_at
  FROM public.poi_reviews r
  GROUP BY r.poi_key
),
sub AS (
  SELECT s.poi_id, MAX(s.tier::text) AS tier
  FROM public.poi_subscriptions s
  WHERE s.expires_at > now()
  GROUP BY s.poi_id
)
SELECT
  b.poi_id,
  b.name,
  b.city,
  LEAST(100,
    GREATEST(0,
      (COALESCE(GREATEST(b.rating_raw, rs.avg_review), 0) / 5.0) * 20 +
      LEAST(COALESCE(rs.review_count,0), 50) * 0.2 +
      (CASE WHEN b.has_photo THEN 10 ELSE 0 END) +
      (CASE WHEN b.claimed THEN 15 ELSE 0 END) +
      (CASE WHEN b.verified THEN 20 ELSE 0 END) +
      (CASE WHEN sub.tier IS NOT NULL THEN 15 ELSE 0 END) +
      (CASE
        WHEN rs.last_review_at IS NULL THEN 0
        WHEN rs.last_review_at > now() - interval '30 days' THEN 10
        WHEN rs.last_review_at > now() - interval '180 days' THEN 5
        ELSE 0
      END)
    )
  )::int AS quality_score,
  b.verified,
  b.claimed,
  COALESCE(rs.review_count, 0) AS review_count,
  COALESCE(rs.avg_review, b.rating_raw) AS avg_review,
  sub.tier,
  now() AS computed_at
FROM base b
LEFT JOIN review_stats rs ON rs.poi_key = b.poi_id::text
LEFT JOIN sub ON sub.poi_id = b.poi_id;

CREATE UNIQUE INDEX idx_poi_quality_poi_id ON public.poi_quality(poi_id);
CREATE INDEX idx_poi_quality_city_score ON public.poi_quality(city, quality_score DESC);

CREATE OR REPLACE FUNCTION public.refresh_poi_quality()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  REFRESH MATERIALIZED VIEW CONCURRENTLY public.poi_quality;
$$;

CREATE OR REPLACE FUNCTION public.get_poi_quality(_poi_ids uuid[])
RETURNS TABLE(poi_id uuid, quality_score int, verified boolean, claimed boolean, tier text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT poi_id, quality_score, verified, claimed, tier
  FROM public.poi_quality
  WHERE poi_id = ANY(_poi_ids);
$$;

-- ============== C5: Indexes for hot paths ==============
CREATE INDEX IF NOT EXISTS idx_pois_city_active ON public.pois(city, is_active);
CREATE INDEX IF NOT EXISTS idx_pois_city_active_verified ON public.pois(city, is_active, verified);
CREATE INDEX IF NOT EXISTS idx_poi_interactions_user_created ON public.poi_interactions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_poi_interactions_poi_action ON public.poi_interactions(poi_id, action);
CREATE INDEX IF NOT EXISTS idx_saved_routes_user_saved ON public.saved_routes(user_id, saved_at DESC);
CREATE INDEX IF NOT EXISTS idx_saved_routes_exemplar ON public.saved_routes(city, is_exemplar) WHERE is_exemplar = true;
CREATE INDEX IF NOT EXISTS idx_poi_reviews_poi_key ON public.poi_reviews(poi_key);
CREATE INDEX IF NOT EXISTS idx_analytics_event_created ON public.analytics_events(event, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_user_created ON public.analytics_events(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_trip_feedback_user ON public.trip_feedback(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stop_feedback_poi ON public.stop_feedback(poi_id);

-- ============== B4: Auto-mark exemplars ==============
CREATE OR REPLACE FUNCTION public.mark_exemplar_on_good_feedback()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.overall_rating >= 4 THEN
    UPDATE public.saved_routes
    SET is_exemplar = true, quality_score = NEW.overall_rating
    WHERE user_id = NEW.user_id
      AND (id::text = NEW.route_id OR payload->>'id' = NEW.route_id);
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trip_feedback_mark_exemplar
AFTER INSERT ON public.trip_feedback
FOR EACH ROW EXECUTE FUNCTION public.mark_exemplar_on_good_feedback();
