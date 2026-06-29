
-- Perf: fast city + active filter used by usePOIs
CREATE INDEX IF NOT EXISTS pois_city_active_idx
  ON public.pois (lower(city), is_active)
  WHERE is_active = true;

-- Perf + idempotent upserts: unique place_id when present
CREATE UNIQUE INDEX IF NOT EXISTS pois_place_id_unique
  ON public.pois (place_id)
  WHERE place_id IS NOT NULL;

-- CSV import job tracking
CREATE TABLE IF NOT EXISTS public.poi_imports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL,
  filename text NOT NULL,
  storage_path text NOT NULL,
  status text NOT NULL DEFAULT 'queued', -- queued | running | completed | failed
  total int NOT NULL DEFAULT 0,
  processed int NOT NULL DEFAULT 0,
  inserted int NOT NULL DEFAULT 0,
  updated int NOT NULL DEFAULT 0,
  skipped int NOT NULL DEFAULT 0,
  errors jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);

ALTER TABLE public.poi_imports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins select imports"
  ON public.poi_imports FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins insert imports"
  ON public.poi_imports FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin') AND admin_id = auth.uid());

CREATE POLICY "Admins update imports"
  ON public.poi_imports FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins delete imports"
  ON public.poi_imports FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- Private bucket for raw CSVs
INSERT INTO storage.buckets (id, name, public)
VALUES ('poi-imports', 'poi-imports', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Admins read poi-imports"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'poi-imports' AND public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins upload poi-imports"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'poi-imports' AND public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins delete poi-imports"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'poi-imports' AND public.has_role(auth.uid(), 'admin'));
