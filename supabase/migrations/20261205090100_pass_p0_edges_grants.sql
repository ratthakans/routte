-- Admin RPCs are admin-only inside (_require_admin); also stop anon from reaching them at all.
revoke execute on function public.admin_get_pass_settings() from public, anon;
revoke execute on function public.admin_set_seller_tax_mode(text) from public, anon;
revoke execute on function public.admin_payout_build(text, date, date) from public, anon;
revoke execute on function public.admin_payout_totals(uuid) from public, anon;
revoke execute on function public.admin_pass_void_redemption(uuid, text) from public, anon;
revoke execute on function public.admin_pass_manual_redeem(uuid, uuid, text) from public, anon;
revoke execute on function public.admin_pass_resend_link(uuid) from public, anon;
revoke execute on function public.admin_pass_orders(text, text, integer, integer) from public, anon;
revoke execute on function public.admin_payout_set_status(uuid, text, text) from public, anon;
-- Trigger function: never callable over the API.
revoke execute on function public.notify_pass_redemption() from public, anon, authenticated;
