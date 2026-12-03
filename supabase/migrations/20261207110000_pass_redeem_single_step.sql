-- Redeem without the one-time code (user decision, 3 Dec 2026). NOT APPLIED: waits for the user's go.
-- New flow: the guest taps "with staff", slides to confirm, and the big live success screen is what staff see.
--
--   pass_redeem(p_token, p_stop_id)          wallet link (anon + authenticated)
--   my_pass_redeem(p_order_id, p_stop_id)    signed-in account (confirmed email)
--
-- Both return exactly what pass_redeem_confirm returns on success, {ok, redemption_id, redeemed_at}, or
-- {error}: not_found | not_paid | expired | wrong_stop | already_redeemed | too_many.
--
-- The old pass_redeem_start / pass_redeem_confirm (and my_pass_redeem_start / _confirm) keep working for clients
-- already shipped. They are DEPRECATED; drop them once no released client calls them.

-- One place records a guest redemption, whichever door it came through.
-- A stop is locked by UNIQUE (order_id, stop_id): of two simultaneous calls one wins. A stop an admin VOIDED can
-- be redeemed again (the old confirm answered already_redeemed for it, although voiding promises the opposite).
create or replace function public._pass_redeem_record(o public.pass_orders, p_stop_id uuid, p_via text)
 returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.pass_route_stops; v_id uuid; v_at timestamptz; v_revived boolean;
begin
  select * into s from public.pass_route_stops where id = p_stop_id and route_id = o.route_id;
  if s.id is null then return jsonb_build_object('error', 'wrong_stop'); end if;
  v_revived := exists (select 1 from public.pass_redemptions where order_id = o.id and stop_id = s.id and status = 'voided');

  insert into public.pass_redemptions (order_id, stop_id, poi_id, merchant_budget_satang)
    values (o.id, s.id, s.poi_id, s.merchant_budget_satang)
    on conflict (order_id, stop_id) do update
      set status = 'confirmed', redeemed_at = now(), voided_at = null, voided_by = null, void_reason = null,
          confirmed_by = null, manual = false, note = null, poi_id = excluded.poi_id,
          merchant_budget_satang = excluded.merchant_budget_satang
      where public.pass_redemptions.status = 'voided'
    returning id, redeemed_at into v_id, v_at;
  if v_id is null then return jsonb_build_object('error', 'already_redeemed'); end if;

  -- A void may have queued a clawback of the merchant's payment: cancel it if it was not netted yet. (If it was,
  -- the earning and the clawback already cancel out and the payout needs a manual correction.)
  if v_revived then
    delete from public.payout_clawbacks
     where payee_kind = 'merchant' and payee_id = s.poi_id and order_id = o.id and stop_id = s.id and applied_run_id is null;
  end if;

  insert into public.admin_actions (actor, action, target_kind, target_id, detail)
    values (auth.uid(), 'pass.redeem', 'pass_order', o.id::text,
            jsonb_build_object('stop_id', s.id, 'poi_id', s.poi_id, 'via', p_via, 'after_void', v_revived));
  return jsonb_build_object('ok', true, 'redemption_id', v_id, 'redeemed_at', v_at);
end $$;
revoke all on function public._pass_redeem_record(public.pass_orders, uuid, text) from public, anon, authenticated;

-- The single step: the checks pass_redeem_start made, the same limit (6 attempts per order and stop per
-- 10 minutes), then the record.
create or replace function public._pass_redeem_now(o public.pass_orders, p_stop_id uuid, p_via text)
 returns jsonb language plpgsql security definer set search_path = public as $$
declare v_ok boolean;
begin
  if o.id is null then return jsonb_build_object('error', 'not_found'); end if;
  if o.status <> 'paid' then return jsonb_build_object('error', 'not_paid'); end if;
  if o.expires_at is not null and o.expires_at < now() then return jsonb_build_object('error', 'expired'); end if;
  if not exists (select 1 from public.pass_route_stops where id = p_stop_id and route_id = o.route_id) then
    return jsonb_build_object('error', 'wrong_stop');
  end if;
  select allowed into v_ok from public.consume_rate_limit('pass_redeem:' || o.id::text || ':' || p_stop_id::text, 6, 600);
  if not coalesce(v_ok, false) then return jsonb_build_object('error', 'too_many'); end if;
  return public._pass_redeem_record(o, p_stop_id, p_via);
end $$;
revoke all on function public._pass_redeem_now(public.pass_orders, uuid, text) from public, anon, authenticated;

create or replace function public.pass_redeem(p_token text, p_stop_id uuid) returns jsonb
 language plpgsql security definer set search_path = public as $$
begin return public._pass_redeem_now(public._pass_order_by_token(p_token), p_stop_id, 'token'); end $$;
revoke all on function public.pass_redeem(text, uuid) from public;
grant execute on function public.pass_redeem(text, uuid) to anon, authenticated;

create or replace function public.my_pass_redeem(p_order_id uuid, p_stop_id uuid) returns jsonb
 language plpgsql security definer set search_path = public as $$
declare o public.pass_orders;
begin
  if auth.uid() is null then return jsonb_build_object('error', 'not_found'); end if;
  select * into o from public.pass_orders where id = p_order_id and lower(buyer_email) = public._my_email();
  return public._pass_redeem_now(o, p_stop_id, 'account');
end $$;
revoke all on function public.my_pass_redeem(uuid, uuid) from public, anon;
grant execute on function public.my_pass_redeem(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------- the old two-step, kept for shipped clients
-- Same behaviour and answers as before; only the recording now goes through _pass_redeem_record.
create or replace function public._pass_redeem_confirm_for(o public.pass_orders, p_stop_id uuid, p_code text)
 returns jsonb language plpgsql security definer set search_path = public as $$
declare v_code_id bigint;
begin
  if o.id is null or o.status <> 'paid' then return jsonb_build_object('error', 'not_found'); end if;
  update public.pass_redeem_codes set used_at = now()
   where id = (select id from public.pass_redeem_codes
                where order_id = o.id and stop_id = p_stop_id and used_at is null and expires_at > now()
                  and code_hash = public._sha256(o.id::text || ':' || p_code)
                order by created_at desc limit 1 for update skip locked)
   returning id into v_code_id;
  if v_code_id is null then return jsonb_build_object('error', 'code_invalid_or_expired'); end if;
  return public._pass_redeem_record(o, p_stop_id, 'code');
end $$;
revoke all on function public._pass_redeem_confirm_for(public.pass_orders, uuid, text) from public, anon, authenticated;

comment on function public.pass_redeem_start(text, uuid) is 'DEPRECATED (3 Dec 2026): use pass_redeem. Kept for shipped clients.';
comment on function public.pass_redeem_confirm(text, uuid, text) is 'DEPRECATED (3 Dec 2026): use pass_redeem. Kept for shipped clients.';
comment on function public.my_pass_redeem_start(uuid, uuid) is 'DEPRECATED (3 Dec 2026): use my_pass_redeem. Kept for shipped clients.';
comment on function public.my_pass_redeem_confirm(uuid, uuid, text) is 'DEPRECATED (3 Dec 2026): use my_pass_redeem. Kept for shipped clients.';

-- ---------------------------------------------------------------- push on a re-redeemed stop
-- trg_notify_pass_redemption (after insert) stays. A voided stop redeemed again is an UPDATE: tell the venue too.
drop trigger if exists trg_notify_pass_redemption_again on public.pass_redemptions;
create trigger trg_notify_pass_redemption_again after update of status on public.pass_redemptions
  for each row when (old.status = 'voided' and new.status = 'confirmed')
  execute function public.notify_pass_redemption();
