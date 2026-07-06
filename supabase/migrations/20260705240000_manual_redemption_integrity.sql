-- Data integrity: manual (offline honor) redemptions must record real values,
-- not arbitrary merchant-supplied ones — otherwise footfall/savings stats (and
-- any dataset we sell) are poisonable. Adds: deal↔POI validation, the real
-- deal value_desc, and a sane amount clamp.
create or replace function public.record_manual_redemption(
  p_poi_id uuid, p_deal_id uuid, p_client_key text, p_amount numeric default null
) returns jsonb
  language plpgsql security definer set search_path to 'public'
as $function$
declare v_value text; v_amount numeric;
begin
  if not exists (select 1 from public.pois where id = p_poi_id and claimed_by = auth.uid()) then
    return jsonb_build_object('ok', false, 'reason', 'not_your_venue');
  end if;

  -- the deal must belong to THIS venue and be published
  select public.deal_value_desc(base_value) into v_value
    from public.deals where id = p_deal_id and poi_id = p_poi_id and status = 'published';
  if v_value is null then
    return jsonb_build_object('ok', false, 'reason', 'bad_deal');
  end if;

  -- clamp the bill amount to a sane range; absurd values are dropped, not stored
  v_amount := case
    when p_amount is null then null
    when p_amount < 0 or p_amount > 100000 then null
    else p_amount end;

  insert into public.redemptions(deal_id, poi_id, value_desc, amount, status, client_key)
    values (p_deal_id, p_poi_id, v_value, v_amount, 'manual_entry', p_client_key)
    on conflict (client_key) do nothing;
  return jsonb_build_object('ok', true);
end;
$function$;
