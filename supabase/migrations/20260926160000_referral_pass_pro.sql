-- The referral give-get pass still granted the retired 'nomad' tier, which
-- every check now reads as free — the reward silently gave nothing. It grants
-- three days of Pro, as intended. is_community_admin (kept only for the
-- archived community tables' policies) resolves those tables in archive.
CREATE OR REPLACE FUNCTION public._grant_referral_pass(p_user uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_existing public.user_subscriptions%rowtype;
begin
  select * into v_existing from public.user_subscriptions where user_id = p_user;
  -- Ongoing paid sub (active, no expiry) must not be clobbered.
  if found and v_existing.status = 'active'
     and (v_existing.expires_at is null or v_existing.expires_at > now())
     and v_existing.tier <> 'free' then
    return;
  end if;

  insert into public.user_subscriptions (user_id, tier, status, provider, provider_subscription_id, expires_at, updated_at)
  values (p_user, 'pro', 'active', 'referral', 'referral_pass', now() + interval '3 days', now())
  on conflict (user_id) do update
    set tier = 'pro', status = 'active', provider = 'referral',
        provider_subscription_id = 'referral_pass',
        expires_at = now() + interval '3 days', updated_at = now();
end;
$function$;
revoke all on function public._grant_referral_pass(uuid) from public, anon, authenticated;
alter function public.is_community_admin(uuid) set search_path = public, archive;
