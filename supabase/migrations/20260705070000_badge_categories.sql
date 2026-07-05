-- =====================================================================
-- ROUTTE Passport — badge categories cleanup
--   Three explicit kinds of badge (badges.source):
--     'tier'      → Routte badges: Routte Go / Pro / Black
--     'community' → partner communities (nomad groups, associations)
--     'corporate' → employer badges, verified by work email domain
-- =====================================================================

-- allow the new 'corporate' source
ALTER TABLE public.badges DROP CONSTRAINT IF EXISTS badges_source_check;
ALTER TABLE public.badges
  ADD CONSTRAINT badges_source_check CHECK (source IN ('tier','community','corporate'));

-- rebrand the Routte tier badges (tier keys stay free/nomad/vip)
UPDATE public.badges SET name = 'Routte Go',    icon = '🟢' WHERE source = 'tier' AND tier = 'free';
UPDATE public.badges SET name = 'Routte Pro',   icon = '🟠' WHERE source = 'tier' AND tier = 'nomad';
UPDATE public.badges SET name = 'Routte Black',  icon = '⚫' WHERE source = 'tier' AND tier = 'vip';

-- ---------- seed a corporate example: Microsoft (domain-verified) ----------
DO $$
DECLARE c uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.communities WHERE slug = 'microsoft') THEN
    INSERT INTO public.communities(slug, name, icon, type, description, join_policy, email_domain, badge_days)
      VALUES ('microsoft','Microsoft','🪟','corporate',
              'Verified Microsoft employees — perks per the Microsoft partnership.',
              'domain','microsoft.com', 365)
      RETURNING id INTO c;
    INSERT INTO public.badges(name, icon, source, community_id)
      VALUES ('Microsoft','🪟','corporate', c);
  END IF;
END $$;

-- normalise: any badge tied to a corporate-type community counts as 'corporate'
UPDATE public.badges b SET source = 'corporate'
  FROM public.communities c
 WHERE b.community_id = c.id AND c.type = 'corporate' AND b.source <> 'corporate';
