-- A role for demo accounts (keynote, launch night, App Store screenshots).
-- On its own because Postgres can't use a new enum value in the transaction
-- that adds it; the demo catalogue that relies on it is the next migration.
alter type public.app_role add value if not exists 'demo';
