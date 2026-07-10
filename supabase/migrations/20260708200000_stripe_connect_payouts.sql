-- Charge-on-scan payments: member pays the full bill via a card saved on
-- file, the platform (Routte's own Stripe account) collects it, and pays
-- merchants back later — net of a take-rate commission — once they've
-- completed Stripe Connect (Express) onboarding. This is the "Separate
-- Charges and Transfers" Connect pattern: money never touches the merchant
-- until Routte explicitly transfers it, so a dispute/refund can be netted
-- out before payout instead of clawed back after.
--
-- Deliberately a separate domain from `redemptions` (the existing % -off /
-- freebie passport-perk flow, where the member still pays the merchant
-- directly at the venue) — this is a distinct product: pay the full bill
-- through the app.

-- Member's saved card, so a merchant can charge them off-session at scan time.
alter table public.profiles
  add column if not exists stripe_customer_id text,
  add column if not exists stripe_default_pm_id text,
  add column if not exists stripe_card_last4 text;

-- One row per venue that has opted into taking app payments. Created by the
-- create-connect-account edge function; charges/payouts_enabled are synced
-- from Stripe's `account.updated` webhook event.
create table if not exists public.merchant_stripe_accounts (
  poi_id uuid primary key references public.pois(id) on delete cascade,
  stripe_account_id text not null unique,
  charges_enabled boolean not null default false,
  payouts_enabled boolean not null default false,
  -- Platform take rate, snapshotted onto each charge at charge time so a
  -- later rate change doesn't retroactively alter historical payouts.
  commission_pct numeric not null default 10,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One row per "pay the bill via passport" charge.
create table if not exists public.pos_charges (
  id uuid primary key default gen_random_uuid(),
  poi_id uuid not null references public.pois(id) on delete cascade,
  member_id uuid not null references auth.users(id) on delete cascade,
  amount numeric not null check (amount > 0),
  currency text not null default 'thb',
  stripe_payment_intent_id text unique,
  status text not null default 'pending' check (status in ('pending', 'succeeded', 'failed', 'refunded')),
  commission_pct numeric not null,
  commission_amount numeric not null default 0,
  net_amount numeric not null default 0,
  payout_id uuid,
  failure_reason text,
  created_at timestamptz not null default now()
);

create index if not exists pos_charges_poi_idx on public.pos_charges(poi_id, created_at);
create index if not exists pos_charges_member_idx on public.pos_charges(member_id, created_at);
create index if not exists pos_charges_payout_idx on public.pos_charges(payout_id);

-- One row per end-of-day (or admin-triggered) batch transfer to a merchant.
create table if not exists public.merchant_payouts (
  id uuid primary key default gen_random_uuid(),
  poi_id uuid not null references public.pois(id) on delete cascade,
  period_start timestamptz not null,
  period_end timestamptz not null,
  gross_amount numeric not null,
  commission_amount numeric not null,
  net_amount numeric not null,
  stripe_transfer_id text,
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed')),
  failure_reason text,
  created_at timestamptz not null default now()
);

create index if not exists merchant_payouts_poi_idx on public.merchant_payouts(poi_id, created_at);

alter table public.pos_charges
  add constraint pos_charges_payout_fk foreign key (payout_id) references public.merchant_payouts(id) on delete set null;

alter table public.merchant_stripe_accounts enable row level security;
alter table public.pos_charges enable row level security;
alter table public.merchant_payouts enable row level security;

-- Reads only — all writes go through service-role edge functions so a Stripe
-- call and the DB write that records it never drift out of sync.
drop policy if exists msa_sel on public.merchant_stripe_accounts;
create policy msa_sel on public.merchant_stripe_accounts for select
  using (exists (select 1 from public.pois p where p.id = poi_id and p.claimed_by = auth.uid())
         or has_role(auth.uid(), 'admin'::app_role));

drop policy if exists pos_charges_sel on public.pos_charges;
create policy pos_charges_sel on public.pos_charges for select
  using (member_id = auth.uid()
         or exists (select 1 from public.pois p where p.id = poi_id and p.claimed_by = auth.uid())
         or has_role(auth.uid(), 'admin'::app_role));

drop policy if exists payouts_sel on public.merchant_payouts;
create policy payouts_sel on public.merchant_payouts for select
  using (exists (select 1 from public.pois p where p.id = poi_id and p.claimed_by = auth.uid())
         or has_role(auth.uid(), 'admin'::app_role));

-- Admin summary RPC: pending (un-transferred) charge totals per venue, so the
-- payout screen doesn't need a raw SELECT across pos_charges from the client.
create or replace function public.admin_pending_payouts()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if not has_role(auth.uid(), 'admin'::app_role) then
    raise exception 'forbidden';
  end if;

  -- Aggregate per venue first, THEN jsonb_agg the venue rows — jsonb_agg
  -- directly over GROUP BY returns one array per group, which blows up the
  -- scalar subquery the moment a second venue has pending charges.
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'poi_id', t.poi_id,
      'venue', t.venue,
      'city', t.city,
      'charge_count', t.charge_count,
      'gross_amount', t.gross_amount,
      'commission_amount', t.commission_amount,
      'net_amount', t.net_amount,
      'payouts_enabled', t.payouts_enabled
    ) order by t.net_amount desc)
    from (
      select c.poi_id, p.name as venue, p.city,
             count(*) as charge_count,
             sum(c.amount) as gross_amount,
             sum(c.commission_amount) as commission_amount,
             sum(c.net_amount) as net_amount,
             coalesce(msa.payouts_enabled, false) as payouts_enabled
      from public.pos_charges c
      join public.pois p on p.id = c.poi_id
      left join public.merchant_stripe_accounts msa on msa.poi_id = c.poi_id
      where c.status = 'succeeded' and c.payout_id is null
      group by c.poi_id, p.name, p.city, msa.payouts_enabled
    ) t
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.admin_pending_payouts() from public;
grant execute on function public.admin_pending_payouts() to authenticated;

-- Resolve a scanned passport QR token into the member to CHARGE — the payment
-- twin of verify_redemption: same ownership check, same rate limit, same
-- atomic single-use claim (kills replay/double-scan), but no perk logic.
-- Runs as the MERCHANT (invoker's auth.uid()), called by the charge-on-scan
-- edge function before it talks to Stripe.
create or replace function public.resolve_pay_token(p_token uuid, p_poi_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_member uuid;
  v_allowed boolean;
  v_name text;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'reason', 'unauthenticated');
  end if;
  if not exists (select 1 from public.pois where id = p_poi_id and claimed_by = auth.uid()) then
    return jsonb_build_object('ok', false, 'reason', 'not_your_venue');
  end if;

  select allowed into v_allowed
    from public.consume_rate_limit('paytoken:' || auth.uid()::text, 60, 60);
  if not v_allowed then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end if;

  update public.redemption_tokens
     set used_at = now()
   where id = p_token and used_at is null and expires_at > now()
   returning user_id into v_member;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'expired_or_used');
  end if;

  select coalesce(display_name, 'Member') into v_name
    from public.profiles where user_id = v_member;

  return jsonb_build_object('ok', true, 'member_id', v_member, 'member_name', coalesce(v_name, 'Member'));
end;
$$;

revoke all on function public.resolve_pay_token(uuid, uuid) from public, anon;
grant execute on function public.resolve_pay_token(uuid, uuid) to authenticated;
