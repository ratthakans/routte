-- Route Pass, P0 money edges (product review 3 Dec 2026). NOT APPLIED: waits for the user's go.
--
-- 1. Seller tax mode (individual seller: no partner WHT, no VAT lines)
-- 2. Redemption corrections: merchant fallback redeem by pass ref, admin void, admin manual redeem
-- 3. Commission clawback on refund (and on a voided redemption) through payout_clawbacks
-- 4. Resend a lost wallet link (rate-limited, no enumeration) and my_passes() for signed-in members
-- 5. Device tokens per app + a push to venue staff when a pass stop is redeemed
-- 6. Audit triggers for direct admin writes; admin can no longer write pass_orders / payout_* / redemptions directly
-- 7. Public reads for routte.to: pass_routes_public(), partner_public(ref)
-- 8. track_pass_event(): analytics for guest pass holders
-- 9. Walk Mode has no Pro cutoff any more (enforced in generate-route)
--
-- Money is integer satang. Every admin write that matters lands in admin_actions.

-- ================================================================ 0. columns and tables
alter table public.pass_redemptions
  add column if not exists confirmed_by uuid references auth.users(id) on delete set null,
  add column if not exists manual boolean not null default false,        -- not confirmed on the guest's own screen
  add column if not exists note text,
  add column if not exists voided_by uuid references auth.users(id) on delete set null,
  add column if not exists void_reason text;

alter table public.payout_lines
  add column if not exists kind text not null default 'earning' check (kind in ('earning', 'clawback')),
  add column if not exists clawback_id bigint;           -- set on kind = 'clawback'; amounts are negative there

-- An earning is unique per payee/order/stop across ALL runs; a clawback per queue row.
drop index if exists public.payout_lines_once;
create unique index if not exists payout_lines_once on public.payout_lines
  (payee_kind, payee_id, order_id, coalesce(stop_id, '00000000-0000-0000-0000-000000000000'::uuid)) where kind = 'earning';
create unique index if not exists payout_lines_clawback_once on public.payout_lines (clawback_id) where kind = 'clawback';

-- Money to take back from a payee who was already paid (or whose run is locked). Netted into the next run.
create table if not exists public.payout_clawbacks (
  id bigserial primary key,
  payee_kind text not null check (payee_kind in ('merchant', 'partner')),
  payee_id uuid not null,
  order_id uuid not null references public.pass_orders(id) on delete restrict,
  stop_id uuid references public.pass_route_stops(id) on delete restrict,
  amount_satang bigint not null check (amount_satang > 0),
  wht_satang bigint not null default 0 check (wht_satang >= 0),
  reason text not null,
  created_at timestamptz not null default now(),
  applied_run_id uuid references public.payout_runs(id) on delete restrict
);
create index if not exists payout_clawbacks_open_idx on public.payout_clawbacks (payee_kind) where applied_run_id is null;
alter table public.payout_clawbacks enable row level security;
drop policy if exists payout_clawbacks_admin_read on public.payout_clawbacks;
create policy payout_clawbacks_admin_read on public.payout_clawbacks for select
  using (public.has_role(auth.uid(), 'admin'::public.app_role));

-- Where a venue is paid (bank transfer). Written by the venue's own staff (merchant_set_payout_account) or an admin.
create table if not exists public.poi_payout_accounts (
  poi_id uuid primary key references public.pois(id) on delete restrict,
  bank text, account_name text, account_no text, tax_id text,
  updated_at timestamptz not null default now()
);
alter table public.poi_payout_accounts enable row level security;
drop policy if exists poi_payout_accounts_admin on public.poi_payout_accounts;
create policy poi_payout_accounts_admin on public.poi_payout_accounts for all
  using (public.has_role(auth.uid(), 'admin'::public.app_role)) with check (public.has_role(auth.uid(), 'admin'::public.app_role));
drop policy if exists poi_payout_accounts_owner on public.poi_payout_accounts;
create policy poi_payout_accounts_owner on public.poi_payout_accounts for select
  using (exists (select 1 from public.pois p where p.id = poi_id and p.claimed_by = auth.uid()));

create table if not exists public.pass_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
alter table public.pass_settings enable row level security;
drop policy if exists pass_settings_admin_read on public.pass_settings;
create policy pass_settings_admin_read on public.pass_settings for select
  using (public.has_role(auth.uid(), 'admin'::public.app_role));
insert into public.pass_settings (key, value) values ('seller_tax_mode', 'individual') on conflict (key) do nothing;

create or replace function public.merchant_set_payout_account(p_poi_id uuid, p_bank text, p_account_name text, p_account_no text, p_tax_id text default null)
 returns void language plpgsql security definer set search_path = public as $$
begin
  if not public._is_poi_staff(p_poi_id) then raise exception 'not_staff' using errcode = '42501'; end if;
  insert into public.poi_payout_accounts (poi_id, bank, account_name, account_no, tax_id)
    values (p_poi_id, left(btrim(p_bank), 80), left(btrim(p_account_name), 120), left(btrim(p_account_no), 40), nullif(left(btrim(coalesce(p_tax_id, '')), 20), ''))
    on conflict (poi_id) do update set bank = excluded.bank, account_name = excluded.account_name,
      account_no = excluded.account_no, tax_id = excluded.tax_id, updated_at = now();
  insert into public.admin_actions (actor, action, target_kind, target_id, detail)
    values (auth.uid(), 'poi.payout_account', 'poi', p_poi_id::text, '{}'::jsonb);   -- never the numbers
end $$;
revoke all on function public.merchant_set_payout_account(uuid, text, text, text, text) from public, anon;
grant execute on function public.merchant_set_payout_account(uuid, text, text, text, text) to authenticated;

-- ================================================================ 1. seller tax mode
-- 'individual' (บุคคลธรรมดา): Routte withholds nothing from partners and writes no VAT lines.
-- 'company': partners flagged is_juristic get 3% WHT on commission lines. VAT lines are not generated yet
-- in either mode (vat_satang stays 0) until the accountant confirms the treatment.
create or replace function public._seller_tax_mode() returns text
 language sql stable security definer set search_path = public as $$
  select coalesce((select value from public.pass_settings where key = 'seller_tax_mode'), 'individual')
$$;
revoke all on function public._seller_tax_mode() from public, anon, authenticated;

create or replace function public.admin_get_pass_settings() returns jsonb
 language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_admin();
  return jsonb_build_object('seller_tax_mode', public._seller_tax_mode());
end $$;
grant execute on function public.admin_get_pass_settings() to authenticated;

create or replace function public.admin_set_seller_tax_mode(p_mode text) returns void
 language plpgsql security definer set search_path = public as $$
declare v_old text := public._seller_tax_mode();
begin
  perform public._require_admin();
  if p_mode not in ('individual', 'company') then raise exception 'mode must be individual or company'; end if;
  insert into public.pass_settings (key, value, updated_by) values ('seller_tax_mode', p_mode, auth.uid())
    on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = auth.uid();
  perform public._admin_log('settings.tax_mode', 'pass_settings', 'seller_tax_mode', jsonb_build_object('from', v_old, 'to', p_mode));
end $$;
grant execute on function public.admin_set_seller_tax_mode(text) to authenticated;

-- ================================================================ 3. payouts: tax mode + clawbacks
-- Replaces admin_payout_build from route_pass_v2: WHT only in 'company' mode, and open clawbacks are netted in.
create or replace function public.admin_payout_build(p_payee_kind text, p_start date, p_end date)
 returns jsonb language plpgsql security definer set search_path = public as $$
declare v_run uuid; v_status text; v_wht boolean := public._seller_tax_mode() = 'company';
begin
  perform public._require_admin();
  if p_payee_kind not in ('merchant', 'partner') then raise exception 'payee_kind must be merchant or partner'; end if;
  if p_end < p_start then raise exception 'period end before start'; end if;

  insert into public.payout_runs (payee_kind, period_start, period_end, created_by)
    values (p_payee_kind, p_start, p_end, auth.uid())
    on conflict (payee_kind, period_start, period_end) do nothing;
  select id, status into v_run, v_status from public.payout_runs
   where payee_kind = p_payee_kind and period_start = p_start and period_end = p_end;
  if v_status <> 'draft' then raise exception 'this run is % and can no longer change', v_status; end if;

  if p_payee_kind = 'merchant' then
    insert into public.payout_lines (payout_run_id, payee_kind, payee_id, order_id, stop_id, amount_satang)
    select v_run, 'merchant', x.poi_id, x.order_id, x.stop_id, x.merchant_budget_satang
      from public.pass_redemptions x
     where x.status = 'confirmed'
       and (x.redeemed_at at time zone 'Asia/Bangkok')::date between p_start and p_end
    on conflict do nothing;
  else
    insert into public.payout_lines (payout_run_id, payee_kind, payee_id, order_id, amount_satang, wht_satang)
    select v_run, 'partner', o.partner_id, o.id, o.partner_commission_satang,
           case when v_wht and p.is_juristic then round(o.partner_commission_satang * 0.03) else 0 end
      from public.pass_orders o join public.partners p on p.id = o.partner_id
     where o.status = 'paid' and o.partner_commission_satang > 0
       and (o.paid_at at time zone 'Asia/Bangkok')::date between p_start and p_end
    on conflict do nothing;
  end if;

  -- Take back what was paid for refunded orders / voided redemptions (negative lines).
  insert into public.payout_lines (payout_run_id, payee_kind, payee_id, order_id, stop_id, amount_satang, wht_satang, kind, clawback_id)
  select v_run, c.payee_kind, c.payee_id, c.order_id, c.stop_id, -c.amount_satang, -c.wht_satang, 'clawback', c.id
    from public.payout_clawbacks c where c.payee_kind = p_payee_kind and c.applied_run_id is null
  on conflict do nothing;
  update public.payout_clawbacks set applied_run_id = v_run where payee_kind = p_payee_kind and applied_run_id is null;

  perform public._admin_log('payout.build', 'payout_run', v_run::text,
    jsonb_build_object('payee_kind', p_payee_kind, 'start', p_start, 'end', p_end, 'tax_mode', case when v_wht then 'company' else 'individual' end));
  return jsonb_build_object('run_id', v_run,
    'lines', (select count(*) from public.payout_lines where payout_run_id = v_run),
    'gross_satang', (select coalesce(sum(amount_satang), 0) from public.payout_lines where payout_run_id = v_run),
    'wht_satang', (select coalesce(sum(wht_satang), 0) from public.payout_lines where payout_run_id = v_run));
end $$;
grant execute on function public.admin_payout_build(text, date, date) to authenticated;

-- Totals per payee for one run, with the payee's name and bank details for the transfer sheet / CSV.
-- Bank details are admin-only: partner_payout_accounts for partners, poi_payout_accounts for venues.
create or replace function public.admin_payout_totals(p_run_id uuid) returns jsonb
 language plpgsql stable security definer set search_path = public as $$
declare v_kind text;
begin
  perform public._require_admin();
  select payee_kind into v_kind from public.payout_runs where id = p_run_id;
  if v_kind is null then raise exception 'no such run'; end if;
  return coalesce((select jsonb_agg(row_to_json(t) order by t.name) from (
    select l.payee_id,
           case when v_kind = 'partner' then pt.name else po.name end as name,
           count(*) as lines,
           sum(l.amount_satang) as gross_satang,
           sum(l.wht_satang) as wht_satang,
           sum(l.amount_satang - l.wht_satang) as net_satang,
           coalesce(a.bank, m.bank) as bank,
           coalesce(a.account_name, m.account_name) as account_name,
           coalesce(a.account_no, m.account_no) as account_no,
           coalesce(a.tax_id, m.tax_id) as tax_id
      from public.payout_lines l
      left join public.partners pt on v_kind = 'partner' and pt.id = l.payee_id
      left join public.partner_payout_accounts a on v_kind = 'partner' and a.partner_id = l.payee_id
      left join public.pois po on v_kind = 'merchant' and po.id = l.payee_id
      left join public.poi_payout_accounts m on v_kind = 'merchant' and m.poi_id = l.payee_id
     where l.payout_run_id = p_run_id
     group by l.payee_id, pt.name, po.name, a.bank, a.account_name, a.account_no, a.tax_id, m.bank, m.account_name, m.account_no, m.tax_id) t), '[]'::jsonb);
end $$;
grant execute on function public.admin_payout_totals(uuid) to authenticated;

-- After a refund (called by the pass-refund edge function with the service key): shrink the partner commission to
-- what the remaining amount earns, and fix or claw back the line that was already built.
create or replace function public._pass_apply_refund_clawback(p_order_id uuid) returns void
 language plpgsql security definer set search_path = public as $$
declare o public.pass_orders; v_new bigint; v_old bigint; ln public.payout_lines; r public.payout_runs;
        v_wht_new bigint; v_eff bigint; v_wht_eff bigint; v_clawed bigint; v_wht_clawed bigint;
begin
  select * into o from public.pass_orders where id = p_order_id for update;
  if o.id is null or o.partner_id is null or o.partner_commission_bp = 0 then return; end if;
  v_old := o.partner_commission_satang;
  v_new := round((o.amount_satang - least(o.refunded_satang, o.amount_satang)) * o.partner_commission_bp / 10000.0);
  if v_new >= v_old then return; end if;
  update public.pass_orders set partner_commission_satang = v_new where id = o.id;

  select * into ln from public.payout_lines
   where kind = 'earning' and payee_kind = 'partner' and payee_id = o.partner_id and order_id = o.id;
  if ln.id is null then
    perform public._admin_log('order.commission_reduced', 'pass_order', o.id::text, jsonb_build_object('from', v_old, 'to', v_new));
    return;                                   -- not built into a run yet: the next build uses the reduced commission
  end if;
  select * into r from public.payout_runs where id = ln.payout_run_id;
  v_wht_new := case when ln.amount_satang = 0 then 0 else round(ln.wht_satang::numeric * v_new / ln.amount_satang) end;

  if r.status = 'draft' then
    if v_new = 0 then delete from public.payout_lines where id = ln.id;
    else update public.payout_lines set amount_satang = v_new, wht_satang = v_wht_new where id = ln.id; end if;
    perform public._admin_log('order.clawback', 'pass_order', o.id::text, jsonb_build_object('mode', 'draft_line_reduced', 'from', v_old, 'to', v_new));
  else
    select coalesce(sum(amount_satang), 0), coalesce(sum(wht_satang), 0) into v_clawed, v_wht_clawed
      from public.payout_clawbacks where order_id = o.id and payee_kind = 'partner';
    v_eff := ln.amount_satang - v_clawed;
    v_wht_eff := ln.wht_satang - v_wht_clawed;
    if v_eff - v_new > 0 then
      insert into public.payout_clawbacks (payee_kind, payee_id, order_id, amount_satang, wht_satang, reason)
        values ('partner', o.partner_id, o.id, v_eff - v_new, greatest(v_wht_eff - v_wht_new, 0), 'refund');
      perform public._admin_log('order.clawback', 'pass_order', o.id::text,
        jsonb_build_object('mode', 'queued', 'amount_satang', v_eff - v_new, 'run_status', r.status));
    end if;
  end if;
end $$;
revoke all on function public._pass_apply_refund_clawback(uuid) from public, anon, authenticated;

-- ================================================================ 2. redemption corrections
create or replace function public._is_poi_staff(p_poi_id uuid) returns boolean
 language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    exists (select 1 from public.pois where id = p_poi_id and claimed_by = auth.uid())
    or public.has_role(auth.uid(), 'admin'::public.app_role))
$$;
revoke all on function public._is_poi_staff(uuid) from public, anon;
grant execute on function public._is_poi_staff(uuid) to authenticated;

-- What the guest sees as "Pass ref" and staff type in: the first 8 hex characters of the order id, upper case.
create or replace function public._pass_ref(p_order_id uuid) returns text
 language sql immutable set search_path = public as $$ select upper(left(replace(p_order_id::text, '-', ''), 8)) $$;

-- Fallback when the guest's phone fails: venue staff enter the pass ref and the stop at THIS venue is redeemed.
-- Errors (message = code): not_staff (42501), too_many, bad_ref, pass_not_found, ambiguous, wrong_venue, already_redeemed.
create or replace function public.merchant_pass_redeem(p_poi_id uuid, p_pass_ref text)
 returns public.pass_redemptions language plpgsql security definer set search_path = public as $$
declare v_ref text := upper(regexp_replace(coalesce(p_pass_ref, ''), '[^0-9A-Za-z]', '', 'g'));
        o public.pass_orders; s public.pass_route_stops; r public.pass_redemptions; n int; v_ok boolean;
begin
  if not public._is_poi_staff(p_poi_id) then raise exception 'not_staff' using errcode = '42501'; end if;
  select allowed into v_ok from public.consume_rate_limit('pass_redeem_ref:' || auth.uid()::text, 20, 60);
  if not v_ok then raise exception 'too_many'; end if;
  if length(v_ref) < 6 then raise exception 'bad_ref'; end if;

  select count(*) into n from public.pass_orders
   where status = 'paid' and (expires_at is null or expires_at > now())
     and upper(left(replace(id::text, '-', ''), length(v_ref))) = v_ref;
  if n = 0 then raise exception 'pass_not_found'; end if;
  if n > 1 then raise exception 'ambiguous'; end if;
  select * into o from public.pass_orders
   where status = 'paid' and (expires_at is null or expires_at > now())
     and upper(left(replace(id::text, '-', ''), length(v_ref))) = v_ref;

  select * into s from public.pass_route_stops where route_id = o.route_id and poi_id = p_poi_id;
  if s.id is null then raise exception 'wrong_venue'; end if;
  if exists (select 1 from public.pass_redemptions where order_id = o.id and stop_id = s.id and status = 'confirmed') then
    raise exception 'already_redeemed';
  end if;

  insert into public.pass_redemptions (order_id, stop_id, poi_id, merchant_budget_satang, confirmed_by, manual, note)
    values (o.id, s.id, p_poi_id, s.merchant_budget_satang, auth.uid(), true, 'venue entered the pass ref')
    on conflict (order_id, stop_id) do update
      set status = 'confirmed', voided_at = null, voided_by = null, void_reason = null, redeemed_at = now(),
          confirmed_by = auth.uid(), manual = true, note = 'venue entered the pass ref', merchant_budget_satang = excluded.merchant_budget_satang
    returning * into r;
  insert into public.admin_actions (actor, action, target_kind, target_id, detail)
    values (auth.uid(), 'merchant.redeem_by_ref', 'pass_order', o.id::text, jsonb_build_object('poi_id', p_poi_id, 'stop_id', s.id));
  return r;
end $$;
revoke all on function public.merchant_pass_redeem(uuid, text) from public, anon;
grant execute on function public.merchant_pass_redeem(uuid, text) to authenticated;

-- Admin removes a redemption (wrong tap, dispute). The merchant line is removed if its run is still a draft,
-- otherwise a clawback is queued and netted into the next run.
create or replace function public.admin_pass_void_redemption(p_redemption_id uuid, p_reason text)
 returns jsonb language plpgsql security definer set search_path = public as $$
declare x public.pass_redemptions; ln public.payout_lines; r public.payout_runs; v_result text := 'none';
begin
  perform public._require_admin();
  if length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'reason_required'; end if;
  select * into x from public.pass_redemptions where id = p_redemption_id for update;
  if x.id is null then raise exception 'not_found'; end if;
  if x.status = 'voided' then raise exception 'already_voided'; end if;
  update public.pass_redemptions
     set status = 'voided', voided_at = now(), voided_by = auth.uid(), void_reason = btrim(p_reason) where id = x.id;

  select * into ln from public.payout_lines
   where kind = 'earning' and payee_kind = 'merchant' and payee_id = x.poi_id and order_id = x.order_id and stop_id = x.stop_id;
  if ln.id is not null then
    select * into r from public.payout_runs where id = ln.payout_run_id;
    if r.status = 'draft' then delete from public.payout_lines where id = ln.id; v_result := 'line_removed';
    else
      insert into public.payout_clawbacks (payee_kind, payee_id, order_id, stop_id, amount_satang, reason)
        values ('merchant', x.poi_id, x.order_id, x.stop_id, ln.amount_satang, 'redemption voided');
      v_result := 'clawback_queued';
    end if;
  end if;
  perform public._admin_log('redemption.void', 'pass_order', x.order_id::text,
    jsonb_build_object('redemption_id', x.id, 'stop_id', x.stop_id, 'reason', btrim(p_reason), 'payout', v_result));
  return jsonb_build_object('ok', true, 'payout', v_result);
end $$;
grant execute on function public.admin_pass_void_redemption(uuid, text) to authenticated;

-- Admin redeems a stop for a guest whose phone failed and the venue could not enter the ref.
create or replace function public.admin_pass_manual_redeem(p_order_id uuid, p_stop_id uuid, p_reason text)
 returns jsonb language plpgsql security definer set search_path = public as $$
declare o public.pass_orders; s public.pass_route_stops; v_id uuid; v_note text := 'needs_payout_fix';
begin
  perform public._require_admin();
  if length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'reason_required'; end if;
  select * into o from public.pass_orders where id = p_order_id for update;
  if o.id is null then raise exception 'not_found'; end if;
  if o.status <> 'paid' then raise exception 'not_redeemable'; end if;
  select * into s from public.pass_route_stops where id = p_stop_id and route_id = o.route_id;
  if s.id is null then raise exception 'wrong_stop'; end if;
  if exists (select 1 from public.pass_redemptions where order_id = o.id and stop_id = s.id and status = 'confirmed') then
    raise exception 'already_redeemed';
  end if;

  insert into public.pass_redemptions (order_id, stop_id, poi_id, merchant_budget_satang, confirmed_by, manual, note)
    values (o.id, s.id, s.poi_id, s.merchant_budget_satang, auth.uid(), true, btrim(p_reason))
    on conflict (order_id, stop_id) do update
      set status = 'confirmed', voided_at = null, voided_by = null, void_reason = null, redeemed_at = now(),
          confirmed_by = auth.uid(), manual = true, note = btrim(p_reason)
    returning id into v_id;

  -- A voided redemption may have a clawback: cancel it if it was not netted yet; if it was, the earning and the
  -- clawback already cancel out and the payout needs a manual correction.
  delete from public.payout_clawbacks
   where payee_kind = 'merchant' and payee_id = s.poi_id and order_id = o.id and stop_id = s.id and applied_run_id is null;
  if exists (select 1 from public.payout_clawbacks where payee_kind = 'merchant' and order_id = o.id and stop_id = s.id and applied_run_id is not null) then
    v_note := 'needs_payout_fix';
  else v_note := 'ok'; end if;
  perform public._admin_log('redemption.manual', 'pass_order', o.id::text,
    jsonb_build_object('redemption_id', v_id, 'stop_id', s.id, 'reason', btrim(p_reason), 'payout', v_note));
  return jsonb_build_object('ok', true, 'redemption_id', v_id, 'payout', v_note);
end $$;
grant execute on function public.admin_pass_manual_redeem(uuid, uuid, text) to authenticated;

-- ================================================================ 4. wallet by account, resend link
-- The wallet JSON, by order. pass_wallet(token) now delegates; it also reports the short pass ref.
create or replace function public._pass_wallet_json(o public.pass_orders) returns jsonb
 language plpgsql stable security definer set search_path = public as $$
begin
  return jsonb_build_object(
    'order', jsonb_build_object('id', o.id, 'ref', public._pass_ref(o.id), 'status', o.status, 'buyer_name', o.buyer_name, 'locale', o.locale,
                                'valid_from', o.valid_from, 'expires_at', o.expires_at, 'amount_satang', o.amount_satang),
    'route', public._pass_route_json(o.route_id)
             || jsonb_build_object('status', (select status from public.pass_routes where id = o.route_id)),
    'redeemed', coalesce((select jsonb_agg(jsonb_build_object('stop_id', stop_id, 'redeemed_at', redeemed_at))
                          from public.pass_redemptions where order_id = o.id and status = 'confirmed'), '[]'::jsonb),
    'notes', coalesce((select jsonb_agg(jsonb_build_object('stop_id', stop_id, 'body', body))
                       from public.guestbook_notes where order_id = o.id), '[]'::jsonb)
  );
end $$;
revoke all on function public._pass_wallet_json(public.pass_orders) from public, anon, authenticated;

create or replace function public.pass_wallet(p_token text)
 returns jsonb language plpgsql stable security definer set search_path = public as $$
declare o public.pass_orders;
begin
  o := public._pass_order_by_token(p_token);
  if o.id is null then return null; end if;
  return public._pass_wallet_json(o);
end $$;
grant execute on function public.pass_wallet(text) to anon, authenticated;

-- The signed-in account's email, only once it has been confirmed: an unverified address must never open
-- somebody else's passes.
create or replace function public._my_email() returns text
 language sql stable security definer set search_path = public, auth as $$
  select lower(u.email) from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null and coalesce(u.email, '') <> ''
$$;
revoke all on function public._my_email() from public, anon, authenticated;

-- Wallet tokens for passes opened by account. The emailed token cannot be recovered in SQL (it is stored as a
-- hash plus an edge-only encryption), so each (order, account) gets its own stable token: an HMAC under a
-- database secret. It works only while the account's email still equals the buyer's.
create table if not exists public.pass_secrets (name text primary key, secret text not null);
alter table public.pass_secrets enable row level security;           -- no policies: definer functions only
revoke all on public.pass_secrets from anon, authenticated;
insert into public.pass_secrets (name, secret) values ('account_link', encode(extensions.gen_random_bytes(32), 'hex'))
  on conflict (name) do nothing;

create table if not exists public.pass_access_tokens (
  token_hash text primary key,
  order_id uuid not null references public.pass_orders(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (order_id, user_id)
);
alter table public.pass_access_tokens enable row level security;     -- no policies: definer functions only
revoke all on public.pass_access_tokens from anon, authenticated;

create or replace function public._account_wallet_token(p_order_id uuid, p_user_id uuid) returns text
 language sql stable security definer set search_path = public, extensions as $$
  select translate(encode(hmac(p_order_id::text || ':' || p_user_id::text,
                               (select secret from public.pass_secrets where name = 'account_link'), 'sha256'), 'base64'), '+/=', '-_')
$$;
revoke all on function public._account_wallet_token(uuid, uuid) from public, anon, authenticated;

-- Every wallet function resolves tokens here: the emailed one, or an account token.
create or replace function public._pass_order_by_token(p_token text)
 returns public.pass_orders language sql stable security definer set search_path = public, auth as $$
  (select o.* from public.pass_orders o where o.access_token_hash = public._sha256(p_token))
  union all
  (select o.* from public.pass_access_tokens t
     join public.pass_orders o on o.id = t.order_id
     join auth.users u on u.id = t.user_id and lower(u.email) = lower(o.buyer_email) and u.email_confirmed_at is not null
    where t.token_hash = public._sha256(p_token))
  limit 1
$$;
revoke all on function public._pass_order_by_token(text) from public, anon, authenticated;

-- The signed-in member's passes (orders bought with their confirmed account email), newest first, each with a
-- wallet token that works with pass_wallet / pass_redeem_* / pass_guestbook_add and /pass/w/<token>.
create or replace function public.my_passes()
 returns table (wallet_token text, title_en text, title_th text, status text, expires_at timestamptz,
                route_slug text, stops_redeemed int, stops_total int,
                order_id uuid, ref text, buyer_name text, amount_satang bigint, created_at timestamptz)
 language plpgsql security definer set search_path = public, extensions as $$
#variable_conflict use_column
declare v_email text := public._my_email();
begin
  if v_email is null then return; end if;
  insert into public.pass_access_tokens (token_hash, order_id, user_id)
    select public._sha256(public._account_wallet_token(o.id, auth.uid())), o.id, auth.uid()
      from public.pass_orders o where lower(o.buyer_email) = v_email and o.status in ('paid', 'refunded')
    on conflict do nothing;
  return query
    select public._account_wallet_token(o.id, auth.uid()), r.title_en, r.title_th, o.status, o.expires_at, r.slug,
           (select count(*)::int from public.pass_redemptions x where x.order_id = o.id and x.status = 'confirmed'),
           (select count(*)::int from public.pass_route_stops s where s.route_id = o.route_id),
           o.id, public._pass_ref(o.id), o.buyer_name, o.amount_satang, o.created_at
      from public.pass_orders o join public.pass_routes r on r.id = o.route_id
     where lower(o.buyer_email) = v_email and o.status in ('paid', 'refunded')
     order by o.created_at desc;
end $$;
revoke all on function public.my_passes() from public, anon;
grant execute on function public.my_passes() to authenticated;

-- Open one of my passes in the app without the emailed link (the signed-in email owns the order).
create or replace function public.my_pass_wallet(p_order_id uuid) returns jsonb
 language plpgsql stable security definer set search_path = public as $$
declare o public.pass_orders;
begin
  if auth.uid() is null then return null; end if;
  select * into o from public.pass_orders where id = p_order_id and lower(buyer_email) = public._my_email();
  if o.id is null then return null; end if;
  return public._pass_wallet_json(o);
end $$;
revoke all on function public.my_pass_wallet(uuid) from public, anon;
grant execute on function public.my_pass_wallet(uuid) to authenticated;

-- Redeem screen for a pass opened by account: same code flow as the token versions.
create or replace function public._pass_redeem_start_for(o public.pass_orders, p_stop_id uuid)
 returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_code text; v_exp timestamptz := now() + interval '90 seconds'; v_recent int;
begin
  if o.id is null then return jsonb_build_object('error', 'not_found'); end if;
  if o.status <> 'paid' then return jsonb_build_object('error', 'not_paid'); end if;
  if o.expires_at is not null and o.expires_at < now() then return jsonb_build_object('error', 'expired'); end if;
  if not exists (select 1 from public.pass_route_stops where id = p_stop_id and route_id = o.route_id) then
    return jsonb_build_object('error', 'wrong_stop');
  end if;
  if exists (select 1 from public.pass_redemptions where order_id = o.id and stop_id = p_stop_id and status = 'confirmed') then
    return jsonb_build_object('error', 'already_redeemed');
  end if;
  select count(*) into v_recent from public.pass_redeem_codes
   where order_id = o.id and stop_id = p_stop_id and created_at > now() - interval '10 minutes';
  if v_recent >= 6 then return jsonb_build_object('error', 'too_many'); end if;
  v_code := lpad((('x' || encode(gen_random_bytes(4), 'hex'))::bit(32)::bigint % 1000000)::text, 6, '0');
  insert into public.pass_redeem_codes (order_id, stop_id, code_hash, expires_at)
    values (o.id, p_stop_id, public._sha256(o.id::text || ':' || v_code), v_exp);
  return jsonb_build_object('code', v_code, 'expires_at', v_exp);
end $$;
revoke all on function public._pass_redeem_start_for(public.pass_orders, uuid) from public, anon, authenticated;

create or replace function public._pass_redeem_confirm_for(o public.pass_orders, p_stop_id uuid, p_code text)
 returns jsonb language plpgsql security definer set search_path = public as $$
declare v_code_id bigint; s public.pass_route_stops; v_id uuid;
begin
  if o.id is null or o.status <> 'paid' then return jsonb_build_object('error', 'not_found'); end if;
  update public.pass_redeem_codes set used_at = now()
   where id = (select id from public.pass_redeem_codes
                where order_id = o.id and stop_id = p_stop_id and used_at is null and expires_at > now()
                  and code_hash = public._sha256(o.id::text || ':' || p_code)
                order by created_at desc limit 1 for update skip locked)
   returning id into v_code_id;
  if v_code_id is null then return jsonb_build_object('error', 'code_invalid_or_expired'); end if;
  select * into s from public.pass_route_stops where id = p_stop_id;
  insert into public.pass_redemptions (order_id, stop_id, poi_id, merchant_budget_satang)
    values (o.id, s.id, s.poi_id, s.merchant_budget_satang)
    on conflict (order_id, stop_id) do nothing
    returning id into v_id;
  if v_id is null then return jsonb_build_object('error', 'already_redeemed'); end if;
  return jsonb_build_object('ok', true, 'redemption_id', v_id, 'redeemed_at', now());
end $$;
revoke all on function public._pass_redeem_confirm_for(public.pass_orders, uuid, text) from public, anon, authenticated;

create or replace function public.pass_redeem_start(p_token text, p_stop_id uuid)
 returns jsonb language plpgsql security definer set search_path = public, extensions as $$
begin return public._pass_redeem_start_for(public._pass_order_by_token(p_token), p_stop_id); end $$;
create or replace function public.pass_redeem_confirm(p_token text, p_stop_id uuid, p_code text)
 returns jsonb language plpgsql security definer set search_path = public as $$
begin return public._pass_redeem_confirm_for(public._pass_order_by_token(p_token), p_stop_id, p_code); end $$;
grant execute on function public.pass_redeem_start(text, uuid) to anon, authenticated;
grant execute on function public.pass_redeem_confirm(text, uuid, text) to anon, authenticated;

create or replace function public.my_pass_redeem_start(p_order_id uuid, p_stop_id uuid) returns jsonb
 language plpgsql security definer set search_path = public, extensions as $$
declare o public.pass_orders;
begin
  if auth.uid() is null then return jsonb_build_object('error', 'not_found'); end if;
  select * into o from public.pass_orders where id = p_order_id and lower(buyer_email) = public._my_email();
  return public._pass_redeem_start_for(o, p_stop_id);
end $$;
create or replace function public.my_pass_redeem_confirm(p_order_id uuid, p_stop_id uuid, p_code text) returns jsonb
 language plpgsql security definer set search_path = public as $$
declare o public.pass_orders;
begin
  if auth.uid() is null then return jsonb_build_object('error', 'not_found'); end if;
  select * into o from public.pass_orders where id = p_order_id and lower(buyer_email) = public._my_email();
  return public._pass_redeem_confirm_for(o, p_stop_id, p_code);
end $$;
revoke all on function public.my_pass_redeem_start(uuid, uuid), public.my_pass_redeem_confirm(uuid, uuid, text) from public, anon;
grant execute on function public.my_pass_redeem_start(uuid, uuid), public.my_pass_redeem_confirm(uuid, uuid, text) to authenticated;

-- "I lost my link": always answers ok (no way to learn which emails have passes). Limited to 3 per email and
-- 10 per IP per hour; when over a limit it quietly does nothing. The edge function pass-resend-link decrypts the
-- links (only the edge holds PASS_TOKEN_KEY) and emails every live pass for that address.
create extension if not exists pg_net;
create or replace function public.pass_resend_link(p_email text) returns jsonb
 language plpgsql security definer set search_path = public, extensions as $$
declare v_email text := lower(btrim(coalesce(p_email, ''))); v_ok boolean; v_ip_ok boolean; v_secret text;
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254 then return jsonb_build_object('ok', true); end if;
  select allowed into v_ok from public.consume_rate_limit('pass_resend:' || v_email, 3, 3600);
  select allowed into v_ip_ok from public.consume_rate_limit('pass_resend_ip:' || coalesce(public._request_ip(), 'unknown'), 10, 3600);
  if not (coalesce(v_ok, false) and coalesce(v_ip_ok, false)) then return jsonb_build_object('ok', true); end if;
  -- Only worth an email when there is something to send.
  if not exists (select 1 from public.pass_orders where lower(buyer_email) = v_email and status = 'paid'
                  and (expires_at is null or expires_at > now())) then
    return jsonb_build_object('ok', true);
  end if;
  select decrypted_secret into v_secret from vault.decrypted_secrets where trim(name) = 'push_secret' limit 1;
  if v_secret is null then raise warning 'pass_resend_link: vault push_secret missing'; return jsonb_build_object('ok', true); end if;
  begin
    perform net.http_post(
      url := 'https://hykhcatdsydtdhtgwrrb.supabase.co/functions/v1/pass-resend-link',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
      body := jsonb_build_object('email', v_email));
  exception when others then raise warning 'pass_resend_link: send failed (%)', sqlerrm;
  end;
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.pass_resend_link(text) to anon, authenticated;

-- Admin side: resend the link for one order (support). Audited.
create or replace function public.admin_pass_resend_link(p_order_id uuid) returns jsonb
 language plpgsql security definer set search_path = public, extensions as $$
declare o public.pass_orders; v_secret text;
begin
  perform public._require_admin();
  select * into o from public.pass_orders where id = p_order_id;
  if o.id is null then raise exception 'not_found'; end if;
  if o.status <> 'paid' then raise exception 'not_paid'; end if;
  select decrypted_secret into v_secret from vault.decrypted_secrets where trim(name) = 'push_secret' limit 1;
  if v_secret is null then raise exception 'email_not_configured'; end if;
  perform net.http_post(
    url := 'https://hykhcatdsydtdhtgwrrb.supabase.co/functions/v1/pass-resend-link',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    body := jsonb_build_object('order_id', o.id));
  perform public._admin_log('order.resend_link', 'pass_order', o.id::text, '{}'::jsonb);
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.admin_pass_resend_link(uuid) to authenticated;

-- ================================================================ 5. device tokens + push on redemption
alter table public.device_tokens add column if not exists app text not null default 'member' check (app in ('member', 'merchant'));
drop function if exists public.register_push_token(text, text);
create or replace function public.register_push_token(p_token text, p_platform text default null, p_app text default 'member')
 returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or p_token is null then return jsonb_build_object('ok', false); end if;
  insert into public.device_tokens (token, user_id, platform, app, updated_at)
    values (p_token, auth.uid(), p_platform, case when p_app = 'merchant' then 'merchant' else 'member' end, now())
    on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, app = excluded.app, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.register_push_token(text, text, text) from public, anon;
grant execute on function public.register_push_token(text, text, text) to authenticated;

-- A stop was redeemed: tell the venue's staff device(s). No guest details in the push.
create or replace function public.notify_pass_redemption() returns trigger
 language plpgsql security definer set search_path = public, extensions as $$
declare v_owner uuid; v_title text; v_secret text;
begin
  if new.status <> 'confirmed' then return new; end if;
  select claimed_by into v_owner from public.pois where id = new.poi_id;
  if v_owner is null then return new; end if;
  select coalesce(nullif(title_en, ''), 'Pass stop') into v_title from public.pass_route_stops where id = new.stop_id;
  select decrypted_secret into v_secret from vault.decrypted_secrets where trim(name) = 'push_secret' limit 1;
  if v_secret is null then raise warning 'notify_pass_redemption: vault push_secret missing'; return new; end if;
  begin
    perform net.http_post(
      url := 'https://hykhcatdsydtdhtgwrrb.supabase.co/functions/v1/send-push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
      body := jsonb_build_object('user_id', v_owner, 'app', 'merchant', 'title', 'Pass redeemed',
                                 'body', v_title || ' · ' || to_char(now() at time zone 'Asia/Bangkok', 'HH24:MI')));
  exception when others then raise warning 'notify_pass_redemption: push failed (%)', sqlerrm;   -- never block a redemption
  end;
  return new;
end $$;
drop trigger if exists trg_notify_pass_redemption on public.pass_redemptions;
create trigger trg_notify_pass_redemption after insert on public.pass_redemptions
  for each row execute function public.notify_pass_redemption();

-- ================================================================ 7. public reads for routte.to
-- Live routes only, in the shape of pass_route_public(slug), for the landing picker and the prerender.
create or replace function public.pass_routes_public() returns jsonb
 language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public._pass_route_json(r.id) order by r.city, r.area, r.vibe), '[]'::jsonb)
    from public.pass_routes r where r.status = 'live'
$$;
grant execute on function public.pass_routes_public() to anon, authenticated;

-- "Recommended by <partner>": the display name of an ACTIVE partner, nothing else (never rates, contacts or bank details).
create or replace function public.partner_public(p_ref text) returns text
 language sql stable security definer set search_path = public as $$
  select p.name from public.partners p
   where p.active and p.ref_code = lower(btrim(coalesce(p_ref, '')))
$$;
grant execute on function public.partner_public(text) to anon, authenticated;

-- ================================================================ 8. guest analytics for pass holders
-- Guests (no account) can only record these pass events, and only with a real wallet token (pass_buy_click
-- happens before there is one). Always answers; never says why something was dropped.
create or replace function public.track_pass_event(p_name text, p_props jsonb default '{}'::jsonb, p_wallet_token text default null)
 returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare o public.pass_orders; v_props jsonb; v_ok boolean;
begin
  if p_name is null or p_name not in ('pass_buy_click', 'pass_redeem_started', 'pass_redeemed', 'pass_wallet_opened', 'pass_redeem_failed') then
    return jsonb_build_object('ok', false);
  end if;
  select allowed into v_ok from public.consume_rate_limit('pass_event_ip:' || coalesce(public._request_ip(), 'unknown'), 120, 3600);
  if not coalesce(v_ok, false) then return jsonb_build_object('ok', false); end if;

  if coalesce(p_wallet_token, '') <> '' then
    o := public._pass_order_by_token(p_wallet_token);
    if o.id is null then return jsonb_build_object('ok', false); end if;
    select allowed into v_ok from public.consume_rate_limit('pass_event_order:' || o.id::text, 200, 3600);
    if not coalesce(v_ok, false) then return jsonb_build_object('ok', false); end if;
  elsif p_name <> 'pass_buy_click' then
    return jsonb_build_object('ok', false);
  end if;

  v_props := case when jsonb_typeof(p_props) = 'object' then p_props else '{}'::jsonb end;
  v_props := v_props - array['token', 'wallet_token', 'access_token', 'email', 'buyer_email', 'name', 'buyer_name', 'phone', 'order_id'];
  if pg_column_size(v_props) > 2048 then v_props := '{}'::jsonb; end if;
  if o.id is not null then v_props := v_props || jsonb_build_object('order_id', o.id); end if;
  insert into public.analytics_events (user_id, event, props) values (auth.uid(), p_name, v_props);
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.track_pass_event(text, jsonb, text) to anon, authenticated;

-- ================================================================ 9. Walk Mode has no end date
-- Enforced in the generate-route edge function (changed in this PR); this only corrects the column's note.
comment on column public.route_generations.kind is
  'route: counts against the free monthly allowance. walk_free: a free member''s Walk Mode (open to everyone, no end date) — recorded, not counted.';

-- ================================================================ 6. audit + stop direct client writes
-- Direct edits by admins (route builder, partners) leave a row in admin_actions without any client code.
create or replace function public._audit_admin_write() returns trigger
 language plpgsql security definer set search_path = public as $$
declare v_kind text := tg_argv[0]; v_action text := tg_argv[1]; v_id text; v_changed jsonb := '{}'::jsonb; k text; v_old jsonb; v_new jsonb;
begin
  if auth.uid() is null then return coalesce(new, old); end if;     -- service/edge writes log themselves
  if tg_op = 'DELETE' then
    v_id := (to_jsonb(old) ->> tg_argv[2]);
    perform public._admin_log(v_action || '.delete', v_kind, v_id, '{}'::jsonb);
    return old;
  end if;
  v_new := to_jsonb(new);
  v_id := v_new ->> tg_argv[2];
  if tg_op = 'UPDATE' then
    v_old := to_jsonb(old);
    for k in select jsonb_object_keys(v_new) loop
      if k not in ('updated_at') and (v_old -> k) is distinct from (v_new -> k) then
        v_changed := v_changed || jsonb_build_object(k, jsonb_build_object('from', v_old -> k, 'to', v_new -> k));
      end if;
    end loop;
    if v_changed = '{}'::jsonb then return new; end if;
    -- status goes through admin_set_route_status (its own row)
    if v_action = 'route.save' and (v_changed - 'status') = '{}'::jsonb then return new; end if;
    v_changed := v_changed - case when v_action = 'route.save' then 'status' else '' end;
  else
    v_changed := jsonb_build_object('created', true);
  end if;
  perform public._admin_log(v_action, v_kind, v_id, jsonb_build_object('changes', v_changed));
  return new;
end $$;
revoke all on function public._audit_admin_write() from public, anon, authenticated;

drop trigger if exists audit_pass_routes on public.pass_routes;
create trigger audit_pass_routes after insert or update or delete on public.pass_routes
  for each row execute function public._audit_admin_write('pass_route', 'route.save', 'id');
drop trigger if exists audit_pass_route_stops on public.pass_route_stops;
create trigger audit_pass_route_stops after insert or update or delete on public.pass_route_stops
  for each row execute function public._audit_admin_write('pass_route_stop', 'route.stop', 'id');
drop trigger if exists audit_partners on public.partners;
create trigger audit_partners after insert or update or delete on public.partners
  for each row execute function public._audit_admin_write('partner', 'partner.save', 'id');
-- Bank details change is logged without the numbers themselves.
create or replace function public._audit_partner_account() returns trigger
 language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return coalesce(new, old); end if;
  perform public._admin_log('partner.payout_account', 'partner', coalesce(new.partner_id, old.partner_id)::text, jsonb_build_object('op', tg_op));
  return coalesce(new, old);
end $$;
revoke all on function public._audit_partner_account() from public, anon, authenticated;
drop trigger if exists audit_partner_accounts on public.partner_payout_accounts;
create trigger audit_partner_accounts after insert or update or delete on public.partner_payout_accounts
  for each row execute function public._audit_partner_account();

-- Orders, redemptions, payout runs and lines change only through RPCs / edge functions from now on.
do $$
declare t text;
begin
  foreach t in array array['pass_orders', 'pass_redemptions', 'payout_runs', 'payout_lines'] loop
    execute format('drop policy if exists %I on public.%I', t || '_admin', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_read', t);
    execute format('create policy %I on public.%I for select using (public.has_role(auth.uid(), ''admin''::public.app_role))', t || '_admin_read', t);
  end loop;
end $$;
