-- Manual check for pass_redeem / my_pass_redeem (20261207110000). Run on staging (or the SQL editor) AFTER the
-- migration. Everything is rolled back. Needs one route with at least two stops. Do not run against live data you
-- care about being locked for the duration.
begin;
do $$
declare
  v_route uuid := (select route_id from public.pass_route_stops group by route_id having count(*) >= 2 limit 1);
  v_s1 uuid; v_s2 uuid; v_order uuid; v_token text := 'zz-check-token'; r jsonb; i int;
begin
  if v_route is null then raise exception 'need a route with two stops'; end if;
  select id into v_s1 from public.pass_route_stops where route_id = v_route order by position limit 1;
  select id into v_s2 from public.pass_route_stops where route_id = v_route order by position offset 1 limit 1;
  insert into public.pass_orders (route_id, buyer_email, amount_satang, status, expires_at, access_token_hash)
    values (v_route, 'check@example.com', 100, 'pending', now() + interval '1 day', public._sha256(v_token)) returning id into v_order;

  assert public.pass_redeem('nope', v_s1) ->> 'error' = 'not_found', 'unknown token';
  assert public.pass_redeem(v_token, v_s1) ->> 'error' = 'not_paid', 'unpaid';
  update public.pass_orders set status = 'paid', expires_at = now() - interval '1 minute' where id = v_order;
  assert public.pass_redeem(v_token, v_s1) ->> 'error' = 'expired', 'expired';
  update public.pass_orders set expires_at = now() + interval '1 day' where id = v_order;
  assert public.pass_redeem(v_token, gen_random_uuid()) ->> 'error' = 'wrong_stop', 'wrong stop';

  r := public.pass_redeem(v_token, v_s1);
  assert (r ->> 'ok')::boolean and r ? 'redemption_id' and r ? 'redeemed_at', 'success shape';
  assert public.pass_redeem(v_token, v_s1) ->> 'error' = 'already_redeemed', 'second time';

  update public.pass_redemptions set status = 'voided' where order_id = v_order and stop_id = v_s1;
  assert (public.pass_redeem(v_token, v_s1) ->> 'ok')::boolean, 'a voided stop can be redeemed again';

  for i in 1..6 loop r := public.pass_redeem(v_token, v_s2); end loop;   -- 1 success, 5 already_redeemed
  assert public.pass_redeem(v_token, v_s2) ->> 'error' = 'too_many', 'seventh attempt is limited';
  raise notice 'pass_redeem checks passed';
end $$;
rollback;
