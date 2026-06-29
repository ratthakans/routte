
-- Performance indexes
CREATE INDEX IF NOT EXISTS idx_stop_feedback_user_created
  ON public.stop_feedback (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_trip_feedback_created
  ON public.trip_feedback (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_saved_routes_saved_at
  ON public.saved_routes (saved_at DESC);

-- Atomic route_cache hit counter
CREATE OR REPLACE FUNCTION public.increment_route_cache_hit(_cache_key text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.route_cache
  SET hit_count = hit_count + 1
  WHERE cache_key = _cache_key;
$$;

-- Discover-pois cache
CREATE TABLE IF NOT EXISTS public.discover_cache (
  cache_key text PRIMARY KEY,
  city text,
  payload jsonb NOT NULL,
  hit_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '1 hour')
);

CREATE INDEX IF NOT EXISTS idx_discover_cache_expires
  ON public.discover_cache (expires_at);

ALTER TABLE public.discover_cache ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admins manage discover cache"
  ON public.discover_cache
  FOR ALL
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
