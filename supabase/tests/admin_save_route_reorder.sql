-- Manual check for admin_save_route (20261206090000): swapping two stops and inserting a stop at the front.
-- Run on a staging database (or the SQL editor) AFTER the migration. Everything is rolled back.
-- Needs at least one admin user and four venues. A failure raises; success prints the NOTICE at the end.
begin;
do $$
declare
  v_admin uuid := (select user_id from public.user_roles where role = 'admin' limit 1);
  v_pois uuid[] := array(select id from public.pois order by created_at limit 4);
  r public.pass_routes; v_route jsonb; v_stop jsonb[]; ids uuid[]; n int;
begin
  if v_admin is null or coalesce(array_length(v_pois, 1), 0) < 4 then raise exception 'need an admin and 4 venues'; end if;
  perform set_config('request.jwt.claim.sub', v_admin::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);

  v_route := jsonb_build_object('slug', 'zz-reorder-check', 'city', 'Phuket', 'area', 'Old Town', 'vibe', 'heritage_local', 'kind', 'full',
                                'title_th', 't', 'title_en', 't', 'price_satang', 129000, 'store_value_satang', 155000, 'valid_days', 30);
  for n in 1..4 loop
    v_stop[n] := jsonb_build_object('poi_id', v_pois[n], 'time_slot', '09:00', 'title_th', 's' || n, 'title_en', 's' || n,
                                    'menu_th', 'm', 'menu_en', 'm', 'store_value_satang', 38750, 'merchant_budget_satang', 18000);
  end loop;

  -- three stops on a new draft route
  r := public.admin_save_route(v_route, jsonb_build_array(v_stop[1], v_stop[2], v_stop[3]));
  ids := array(select id from public.pass_route_stops where route_id = r.id order by position);
  v_route := v_route || jsonb_build_object('id', r.id);
  for n in 1..3 loop v_stop[n] := v_stop[n] || jsonb_build_object('id', ids[n]); end loop;

  -- 1) swap stop 1 and stop 2
  perform public.admin_save_route(v_route, jsonb_build_array(v_stop[2], v_stop[1], v_stop[3]));
  assert array(select id from public.pass_route_stops where route_id = r.id order by position) = array[ids[2], ids[1], ids[3]], 'swap failed';

  -- 2) insert a new stop at the front (every existing stop moves down one)
  perform public.admin_save_route(v_route, jsonb_build_array(v_stop[4], v_stop[2], v_stop[1], v_stop[3]));
  assert (select count(*) from public.pass_route_stops where route_id = r.id) = 4, 'insert at front: wrong count';
  assert (select array_agg(id order by position) from public.pass_route_stops where route_id = r.id and position > 1)
         = array[ids[2], ids[1], ids[3]], 'insert at front: order wrong';
  assert (select poi_id from public.pass_route_stops where route_id = r.id and position = 1) = v_pois[4], 'new stop not first';

  raise notice 'admin_save_route reorder checks passed';
end $$;
rollback;
