-- Server-side sales gate. NOT APPLIED: waits for the user's go.
-- Until now the only gate was in the web app; pass-checkout sold whenever a route was live.
-- pass_settings is a key/value table, so the switch is the row 'sales_open' = 'true' | 'false' (default false).
-- pass-checkout refuses with {code: 'sales_closed'} unless it reads exactly 'true' (a missing row or a read
-- error also means closed).

insert into public.pass_settings (key, value) values ('sales_open', 'false') on conflict (key) do nothing;

create or replace function public.admin_get_pass_settings() returns jsonb
 language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_admin();
  return jsonb_build_object(
    'seller_tax_mode', public._seller_tax_mode(),
    'sales_open', coalesce((select value = 'true' from public.pass_settings where key = 'sales_open'), false));
end $$;
revoke execute on function public.admin_get_pass_settings() from public, anon;
grant execute on function public.admin_get_pass_settings() to authenticated;

create or replace function public.admin_set_sales_open(p_open boolean) returns void
 language plpgsql security definer set search_path = public as $$
declare v_old text;
begin
  perform public._require_admin();
  if p_open is null then raise exception 'p_open is required'; end if;
  select value into v_old from public.pass_settings where key = 'sales_open';
  insert into public.pass_settings (key, value, updated_by) values ('sales_open', p_open::text, auth.uid())
    on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = auth.uid();
  perform public._admin_log('settings.sales_open', 'pass_settings', 'sales_open',
    jsonb_build_object('from', coalesce(v_old, 'false'), 'to', p_open::text));
end $$;
revoke execute on function public.admin_set_sales_open(boolean) from public, anon;
grant execute on function public.admin_set_sales_open(boolean) to authenticated;
