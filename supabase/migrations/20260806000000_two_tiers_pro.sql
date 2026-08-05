-- Collapse the passport to two tiers: free, and 'pro'.
--
-- 'nomad' and 'vip' were product names ("Routter", "Vanguard") that leaked into
-- the data model. The product is now ROUTTE and ROUTTE Pro, and carrying two
-- paid tiers meant two App Store products, two RevenueCat entitlements and two
-- of everything downstream, for a ladder nobody was climbing yet.
--
-- Safe to run more than once.

BEGIN;

-- ---------- corporate_accounts.tier_granted ----------
-- The CHECK is inline and therefore auto-named; find it rather than guessing.
DO $$
DECLARE c_name text;
BEGIN
  SELECT con.conname INTO c_name
  FROM pg_constraint con
  JOIN pg_class rel ON rel.oid = con.conrelid
  JOIN pg_namespace ns ON ns.oid = rel.relnamespace
  WHERE ns.nspname = 'public'
    AND rel.relname = 'corporate_accounts'
    AND con.contype = 'c'
    AND pg_get_constraintdef(con.oid) ILIKE '%tier_granted%'
  LIMIT 1;

  IF c_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.corporate_accounts DROP CONSTRAINT %I', c_name);
  END IF;
END $$;

UPDATE public.corporate_accounts
   SET tier_granted = 'pro'
 WHERE tier_granted IN ('nomad', 'vip');

ALTER TABLE public.corporate_accounts
  ADD CONSTRAINT corporate_accounts_tier_granted_check
  CHECK (tier_granted IN ('pro'));

-- ---------- live subscriptions ----------
-- Anyone mid-subscription keeps their access; only the label changes. A former
-- Vanguard lands on Pro, which is now the whole paid product.
UPDATE public.user_subscriptions
   SET tier = 'pro', updated_at = now()
 WHERE tier IN ('nomad', 'vip');

-- ---------- tier badges ----------
-- badges carries a partial unique index (uq_badges_tier on tier WHERE
-- source='tier'), so promoting both paid badges to 'pro' in one statement would
-- collide. Promote the Routter badge and leave the Vanguard row where it is:
-- user_badges references badges ON DELETE CASCADE, so deleting it would quietly
-- strip the badge from anyone who earned it. Nothing queries tier='vip' any
-- more, so the row is inert.
UPDATE public.badges
   SET tier = 'pro', name = 'ROUTTE Pro'
 WHERE source = 'tier'
   AND tier = 'nomad'
   AND NOT EXISTS (
     SELECT 1 FROM public.badges b2 WHERE b2.source = 'tier' AND b2.tier = 'pro'
   );

COMMIT;
