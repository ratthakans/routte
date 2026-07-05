-- Rename Routte tier badges: Visitor → Routter → Vanguard (tier keys unchanged).
UPDATE public.badges SET name = 'Visitor'  WHERE source = 'tier' AND tier = 'free';
UPDATE public.badges SET name = 'Routter'  WHERE source = 'tier' AND tier = 'nomad';
UPDATE public.badges SET name = 'Vanguard' WHERE source = 'tier' AND tier = 'vip';
