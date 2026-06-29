
-- POI extra fields
ALTER TABLE public.pois
  ADD COLUMN IF NOT EXISTS address text,
  ADD COLUMN IF NOT EXISTS district text,
  ADD COLUMN IF NOT EXISTS province text,
  ADD COLUMN IF NOT EXISTS country text DEFAULT 'TH',
  ADD COLUMN IF NOT EXISTS postal_code text,
  ADD COLUMN IF NOT EXISTS place_id text,
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS website text,
  ADD COLUMN IF NOT EXISTS social_url text,
  ADD COLUMN IF NOT EXISTS price_range text,
  ADD COLUMN IF NOT EXISTS cover_photo_url text,
  ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS best_time text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS suggested_for text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS priority_score integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS accessibility boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS claimed_by uuid;

CREATE INDEX IF NOT EXISTS idx_pois_city ON public.pois (city);
CREATE INDEX IF NOT EXISTS idx_pois_place_id ON public.pois (place_id);
CREATE INDEX IF NOT EXISTS idx_pois_priority ON public.pois (priority_score DESC);

-- Subscription tier enum
DO $$ BEGIN
  CREATE TYPE public.subscription_tier AS ENUM ('standard', 'pro', 'premium');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- poi_subscriptions table
CREATE TABLE IF NOT EXISTS public.poi_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poi_id uuid NOT NULL REFERENCES public.pois(id) ON DELETE CASCADE,
  tier public.subscription_tier NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  auto_renew boolean NOT NULL DEFAULT false,
  payment_ref text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_poi_subs_poi ON public.poi_subscriptions (poi_id);
CREATE INDEX IF NOT EXISTS idx_poi_subs_expires ON public.poi_subscriptions (expires_at DESC);

ALTER TABLE public.poi_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Active subscriptions visible to all"
  ON public.poi_subscriptions FOR SELECT TO public
  USING (expires_at > now());

CREATE POLICY "Admins view all subscriptions"
  ON public.poi_subscriptions FOR SELECT TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins insert subscriptions"
  ON public.poi_subscriptions FOR INSERT TO authenticated
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins update subscriptions"
  ON public.poi_subscriptions FOR UPDATE TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins delete subscriptions"
  ON public.poi_subscriptions FOR DELETE TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER update_poi_subscriptions_updated_at
  BEFORE UPDATE ON public.poi_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
