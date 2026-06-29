
-- 1. Extend pois with curated metadata
ALTER TABLE public.pois
  ADD COLUMN IF NOT EXISTS explore_category text CHECK (explore_category IN ('places','food','activities')),
  ADD COLUMN IF NOT EXISTS mood text,
  ADD COLUMN IF NOT EXISTS rating numeric(2,1),
  ADD COLUMN IF NOT EXISTS reviews int DEFAULT 0,
  ADD COLUMN IF NOT EXISTS highlights text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS opening_hours text,
  ADD COLUMN IF NOT EXISTS dwell_minutes int DEFAULT 50,
  ADD COLUMN IF NOT EXISTS crowd_level text CHECK (crowd_level IN ('Quiet','Moderate','Busy'));

CREATE INDEX IF NOT EXISTS pois_city_active_idx ON public.pois (city, is_active);
CREATE INDEX IF NOT EXISTS pois_explore_category_idx ON public.pois (explore_category);

-- 2. poi_photos
CREATE TABLE IF NOT EXISTS public.poi_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poi_id uuid NOT NULL REFERENCES public.pois(id) ON DELETE CASCADE,
  url text NOT NULL,
  sort_order int NOT NULL DEFAULT 0,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS poi_photos_poi_idx ON public.poi_photos (poi_id, sort_order);
ALTER TABLE public.poi_photos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "POI photos viewable when poi active or admin"
  ON public.poi_photos FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM public.pois p WHERE p.id = poi_id AND (p.is_active OR public.has_role(auth.uid(),'admin')))
  );

CREATE POLICY "Admins manage poi photos insert"
  ON public.poi_photos FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins manage poi photos update"
  ON public.poi_photos FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins manage poi photos delete"
  ON public.poi_photos FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(),'admin'));

-- 3. saved_routes
CREATE TABLE IF NOT EXISTS public.saved_routes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  city text,
  transport text,
  daypart text,
  payload jsonb NOT NULL,
  completed_at timestamptz,
  saved_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS saved_routes_user_idx ON public.saved_routes (user_id, saved_at DESC);
ALTER TABLE public.saved_routes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users select own saved_routes" ON public.saved_routes FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users insert own saved_routes" ON public.saved_routes FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own saved_routes" ON public.saved_routes FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users delete own saved_routes" ON public.saved_routes FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- 4. wishlist
CREATE TABLE IF NOT EXISTS public.wishlist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  poi_id uuid NOT NULL REFERENCES public.pois(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, poi_id)
);
ALTER TABLE public.wishlist ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users select own wishlist" ON public.wishlist FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users insert own wishlist" ON public.wishlist FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own wishlist" ON public.wishlist FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- 5. picks
CREATE TABLE IF NOT EXISTS public.picks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  poi_id uuid NOT NULL REFERENCES public.pois(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, poi_id)
);
ALTER TABLE public.picks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users select own picks" ON public.picks FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users insert own picks" ON public.picks FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own picks" ON public.picks FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- 6. Storage bucket for POI photos
INSERT INTO storage.buckets (id, name, public)
VALUES ('poi-photos', 'poi-photos', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "POI photos public read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'poi-photos');
CREATE POLICY "Admins upload POI photos"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'poi-photos' AND public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins update POI photos"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'poi-photos' AND public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins delete POI photos"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'poi-photos' AND public.has_role(auth.uid(),'admin'));
