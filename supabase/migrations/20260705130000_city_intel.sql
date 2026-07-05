-- =====================================================================
-- ROUTTE — City Intelligence: what a nomad needs to pick the next city
-- (monthly cost, wifi, visa note, best months, vibe, a nomad score).
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.city_intel (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  city             text NOT NULL,
  country          text NOT NULL,
  emoji            text NOT NULL DEFAULT '🌆',
  monthly_cost_usd int,
  wifi_mbps        int,
  visa_note        text,
  best_months      text,
  vibe             text,
  nomad_score      int,     -- 1-10
  status           text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (city, country)
);
ALTER TABLE public.city_intel ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "City intel readable" ON public.city_intel;
CREATE POLICY "City intel readable" ON public.city_intel
  FOR SELECT TO authenticated USING (status = 'active' OR has_role(auth.uid(), 'admin'::app_role));
DROP POLICY IF EXISTS "Admins manage city intel" ON public.city_intel;
CREATE POLICY "Admins manage city intel" ON public.city_intel
  FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

INSERT INTO public.city_intel (city, country, emoji, monthly_cost_usd, wifi_mbps, visa_note, best_months, vibe, nomad_score)
SELECT * FROM (VALUES
  ('Chiang Mai',   'Thailand',   '🏔️', 1000, 90,  'DTV / visa-exempt 60d', 'Nov–Feb', 'The nomad capital — cheap, social, great cafés', 9),
  ('Bangkok',      'Thailand',   '🏙️', 1500, 100, 'DTV / visa-exempt 60d', 'Nov–Feb', 'Big-city energy, coworking, food, transport', 8),
  ('Phuket',       'Thailand',   '🏝️', 1600, 80,  'DTV / visa-exempt 60d', 'Nov–Apr', 'Beach + a growing nomad scene', 7),
  ('Koh Phangan',  'Thailand',   '🌴', 1200, 60,  'Visa-exempt 60d',       'Dec–Mar', 'Island wellness + community',   7),
  ('Da Nang',      'Vietnam',    '🏖️', 1000, 90,  'E-visa 90d',            'Feb–May', 'Beach city, fast wifi, cheap',  8),
  ('Bali (Canggu)','Indonesia',  '🌺', 1500, 40,  'B211A / KITAS',         'Apr–Oct', 'Surf + cafés, big scene, patchy wifi', 8),
  ('Lisbon',       'Portugal',   '🚋', 2500, 120, 'D8 digital-nomad visa', 'Apr–Oct', 'EU base, great weather, pricier', 7),
  ('Mexico City',  'Mexico',     '🌮', 1800, 80,  'Tourist 180d',          'Oct–Apr', 'Culture, food, timezone for US', 7)
) AS v(city, country, emoji, monthly_cost_usd, wifi_mbps, visa_note, best_months, vibe, nomad_score)
WHERE NOT EXISTS (SELECT 1 FROM public.city_intel LIMIT 1);
