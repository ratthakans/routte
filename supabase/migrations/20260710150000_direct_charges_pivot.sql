-- Thailand-registered Stripe platforms cannot use "separate charges and
-- transfers" or destination charges — Stripe support confirms only DIRECT
-- charges are supported (charge created ON the connected account, platform
-- takes a cut via application_fee_amount). This replaces the "hold in
-- platform balance, batch-transfer nightly" design from
-- 20260708200000_stripe_connect_payouts.sql with the TH-compatible flow.
--
-- A member's card is saved once on the PLATFORM account (unchanged — that's
-- how one card works across every venue). To charge it on a DIFFERENT
-- (connected) account, Stripe requires cloning the Customer + PaymentMethod
-- onto that connected account first (a one-time API call per member×venue
-- pair, documented as "shared payment methods"). Cache the clone so repeat
-- visits don't re-clone every time.
create table if not exists public.pos_payment_method_clones (
  member_id uuid not null references auth.users(id) on delete cascade,
  stripe_account_id text not null,
  cloned_customer_id text not null,
  cloned_pm_id text not null,
  created_at timestamptz not null default now(),
  primary key (member_id, stripe_account_id)
);
alter table public.pos_payment_method_clones enable row level security;
-- No client policies — service-role (edge function) access only.
