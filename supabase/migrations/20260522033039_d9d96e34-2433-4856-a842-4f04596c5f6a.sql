
-- Rate limit table for edge functions (per key sliding window)
CREATE TABLE IF NOT EXISTS public.rate_limits (
  key text PRIMARY KEY,
  window_start timestamptz NOT NULL DEFAULT now(),
  count integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;
-- only service role writes; no policies = locked down for clients
CREATE POLICY "admins read rate limits" ON public.rate_limits
  FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));

-- Atomic check-and-increment
CREATE OR REPLACE FUNCTION public.consume_rate_limit(_key text, _max integer, _window_seconds integer)
RETURNS TABLE(allowed boolean, remaining integer, reset_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rec public.rate_limits%ROWTYPE;
  now_ts timestamptz := now();
BEGIN
  INSERT INTO public.rate_limits (key, window_start, count)
  VALUES (_key, now_ts, 0)
  ON CONFLICT (key) DO NOTHING;

  SELECT * INTO rec FROM public.rate_limits WHERE key = _key FOR UPDATE;

  IF rec.window_start + make_interval(secs => _window_seconds) < now_ts THEN
    rec.window_start := now_ts;
    rec.count := 0;
  END IF;

  IF rec.count >= _max THEN
    UPDATE public.rate_limits SET updated_at = now_ts WHERE key = _key;
    RETURN QUERY SELECT false, 0, rec.window_start + make_interval(secs => _window_seconds);
    RETURN;
  END IF;

  UPDATE public.rate_limits
  SET count = rec.count + 1, window_start = rec.window_start, updated_at = now_ts
  WHERE key = _key;

  RETURN QUERY SELECT true, GREATEST(0, _max - rec.count - 1), rec.window_start + make_interval(secs => _window_seconds);
END;
$$;

-- Social proof: per route-name+city aggregate from saved_routes + trip_feedback
CREATE OR REPLACE FUNCTION public.get_route_social_proof(_name text, _city text)
RETURNS TABLE(saves bigint, avg_rating numeric, ratings bigint)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  WITH s AS (
    SELECT id FROM public.saved_routes
    WHERE name ILIKE _name AND (city ILIKE (_city || '%') OR _city IS NULL)
  )
  SELECT
    (SELECT count(*) FROM s),
    (SELECT round(avg(overall_rating)::numeric, 2) FROM public.trip_feedback tf
       WHERE tf.route_id IN (SELECT id::text FROM s)),
    (SELECT count(*) FROM public.trip_feedback tf
       WHERE tf.route_id IN (SELECT id::text FROM s));
$$;
