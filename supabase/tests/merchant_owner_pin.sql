-- Run after 20261207090000 on a database that has it, e.g. `psql -f`. Everything is rolled back.
-- Needs one claimed venue. Prints nothing on success; any failed expectation raises.
begin;
do $$
declare v_poi uuid; v_owner uuid; r jsonb; v_old text := extract(epoch from now() - interval '1 hour')::bigint::text;
        v_now text := extract(epoch from now())::bigint::text;
begin
  select id, claimed_by into v_poi, v_owner from public.pois where claimed_by is not null limit 1;
  if v_poi is null then raise exception 'no claimed venue to test with'; end if;

  -- staff on a long-signed-in phone cannot set a PIN
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated', 'session_id', 's1',
    'amr', json_build_array(json_build_object('method', 'password', 'timestamp', v_old::bigint)))::text, true);
  begin
    perform public.merchant_set_owner_pin(v_poi, '123456');
    raise exception 'expected password_required';
  exception when others then if sqlerrm <> 'password_required' then raise; end if;
  end;

  -- right after a password sign-in the owner can
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated', 'session_id', 's1',
    'amr', json_build_array(json_build_object('method', 'password', 'timestamp', v_now::bigint)))::text, true);
  perform public.merchant_set_owner_pin(v_poi, '123456');

  -- another session on the same login is locked until it enters the PIN
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated', 'session_id', 's2')::text, true);
  if public._owner_unlocked(v_poi) then raise exception 'session s2 should be locked'; end if;
  begin
    perform public.merchant_set_payout_account(v_poi, 'b', 'n', '1234567890');
    raise exception 'expected owner_required';
  exception when others then if sqlerrm <> 'owner_required' then raise; end if;
  end;
  r := public.merchant_verify_owner_pin(v_poi, '000000');
  if r ->> 'error' <> 'wrong_pin' then raise exception 'expected wrong_pin, got %', r; end if;
  r := public.merchant_verify_owner_pin(v_poi, '123456');
  if not (r ->> 'ok')::boolean then raise exception 'expected ok, got %', r; end if;
  if not public._owner_unlocked(v_poi) then raise exception 's2 should be unlocked'; end if;
  perform public.merchant_owner_lock(v_poi);
  if public._owner_unlocked(v_poi) then raise exception 's2 should be locked again'; end if;

  -- five wrong tries, then even the right PIN waits
  for i in 1..5 loop perform public.merchant_verify_owner_pin(v_poi, '000000'); end loop;
  r := public.merchant_verify_owner_pin(v_poi, '123456');
  if r ->> 'error' <> 'too_many' then raise exception 'expected too_many, got %', r; end if;
end $$;
rollback;
