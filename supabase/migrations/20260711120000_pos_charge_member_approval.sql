-- Member-approved payments: a scan no longer charges instantly. The merchant
-- creates a PENDING pos_charge, the member sees "Pay ฿X at <venue>?" on their
-- phone (realtime) and confirms before any money moves.

-- 'declined' state (member said no) + a denormalized venue name so the member's
-- approval sheet doesn't need a join over realtime, and a requested_at stamp so
-- a stale request can auto-expire.
alter table public.pos_charges
  drop constraint if exists pos_charges_status_check;
alter table public.pos_charges
  add constraint pos_charges_status_check
  check (status = any (array['pending','succeeded','failed','refunded','declined']));

alter table public.pos_charges
  add column if not exists poi_name text,
  add column if not exists requested_at timestamptz;

-- Realtime so the member's app is notified the instant a request appears, and
-- the merchant's app the instant it resolves. Members already have a SELECT
-- policy for their own rows (member_id = auth.uid()); merchants for their venue.
alter table public.pos_charges replica identity full;
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pos_charges'
  ) then
    execute 'alter publication supabase_realtime add table public.pos_charges';
  end if;
end $$;
