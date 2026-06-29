-- Web Vitals telemetry
CREATE TABLE IF NOT EXISTS public.web_vitals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  metric_name TEXT NOT NULL,
  metric_value DOUBLE PRECISION NOT NULL,
  rating TEXT,
  metric_id TEXT,
  session_id TEXT,
  path TEXT,
  ua TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_web_vitals_created ON public.web_vitals (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_web_vitals_name_created ON public.web_vitals (metric_name, created_at DESC);

ALTER TABLE public.web_vitals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anyone can insert web vitals" ON public.web_vitals;
CREATE POLICY "anyone can insert web vitals"
  ON public.web_vitals FOR INSERT
  WITH CHECK (true);

DROP POLICY IF EXISTS "admins can view web vitals" ON public.web_vitals;
CREATE POLICY "admins can view web vitals"
  ON public.web_vitals FOR SELECT
  USING (has_role(auth.uid(), 'admin'::app_role));

-- Auto-refresh materialized views every 15 min
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Drop existing schedules with the same names to avoid duplicates
DO $$
BEGIN
  PERFORM cron.unschedule('refresh-poi-quality-15m');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
  PERFORM cron.unschedule('refresh-city-poi-trends-15m');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

SELECT cron.schedule(
  'refresh-poi-quality-15m',
  '*/15 * * * *',
  $$ SELECT public.refresh_poi_quality(); $$
);

SELECT cron.schedule(
  'refresh-city-poi-trends-15m',
  '*/15 * * * *',
  $$ SELECT public.refresh_city_poi_trends(); $$
);