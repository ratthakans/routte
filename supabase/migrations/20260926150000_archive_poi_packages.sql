-- Paid venue packages (Boost / Featured) were removed (2026-09): nothing a
-- venue pays for may affect where it appears. Their table held one expired
-- test row and nothing reads it; the Stripe webhook no longer writes it.
alter table if exists public.poi_subscriptions set schema archive;
