-- =====================================================================
-- ROUTTE — work-spot layer: nomad-friendly places to work from
-- (wifi / power / noise / price / hours), with a "Focus now" signal.
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.work_spots (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  city        text NOT NULL,
  area        text,
  lat         double precision,
  lng         double precision,
  wifi_mbps   int,
  has_power   boolean NOT NULL DEFAULT true,
  noise       text CHECK (noise IN ('quiet','moderate','lively')),
  price_band  text CHECK (price_band IN ('$','$$','$$$')),
  open_hour   int,                 -- local hour 0-24
  close_hour  int,
  vibe        text,
  poi_id      uuid REFERENCES public.pois(id) ON DELETE SET NULL,
  verified    boolean NOT NULL DEFAULT true,
  status      text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_work_spots_city ON public.work_spots(city) WHERE status = 'active';
ALTER TABLE public.work_spots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Work spots readable" ON public.work_spots;
CREATE POLICY "Work spots readable" ON public.work_spots
  FOR SELECT TO authenticated
  USING (status = 'active' OR has_role(auth.uid(), 'admin'::app_role));
DROP POLICY IF EXISTS "Admins manage work spots" ON public.work_spots;
CREATE POLICY "Admins manage work spots" ON public.work_spots
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- ---------- seed a few Chiang Mai work spots (pilot samples) ----------
INSERT INTO public.work_spots (name, city, area, wifi_mbps, has_power, noise, price_band, open_hour, close_hour, vibe)
SELECT * FROM (VALUES
  ('The Workshop CM',        'Chiang Mai', 'Nimman',    120, true,  'moderate', '$$',  0,  24, 'Dedicated coworking, 24/7, standing desks'),
  ('Nimman Roasters',        'Chiang Mai', 'Nimman',     80, true,  'quiet',    '$$',  8,  20, 'Specialty coffee, calm corners, great light'),
  ('Ping River Cowork',      'Chiang Mai', 'Riverside', 100, true,  'moderate', '$$',  9,  21, 'Riverside desks, meeting rooms'),
  ('Santitham Focus Cafe',   'Chiang Mai', 'Santitham',  60, true,  'quiet',    '$',   8,  22, 'Local, cheap, quiet — nomad favourite'),
  ('Old Town Slow Bar',      'Chiang Mai', 'Old City',   40, true,  'quiet',    '$',   7,  18, 'Slow mornings inside the moat'),
  ('Maya Rooftop Cafe',      'Chiang Mai', 'Nimman',     50, false, 'lively',   '$$', 10,  22, 'Views + buzz, better for calls than deep work')
) AS v(name, city, area, wifi_mbps, has_power, noise, price_band, open_hour, close_hour, vibe)
WHERE NOT EXISTS (SELECT 1 FROM public.work_spots WHERE city = 'Chiang Mai');
