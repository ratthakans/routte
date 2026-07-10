-- v1.1 retention pair:
--  1) Referral give-get — when a referral is recorded, BOTH sides get a
--     3-day Routter (nomad) pass, but only if they aren't already on an
--     active ongoing subscription (mirrors the Trip Pass "lift free users
--     only" rule in stripe-webhook). Rewarded strictly on the FIRST insert
--     so re-submitting a code can't farm passes.
--  2) Scheduled push nudges — pg_cron → push-nudges edge function:
--     Saturday-morning plan nudge + daily stale-route reminder.

-- ---------- 1) referral give-get ----------

-- Internal helper: grant a 3-day nomad pass if the user is effectively free.
create or replace function public._grant_referral_pass(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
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
  values (p_user, 'nomad', 'active', 'referral', 'referral_pass', now() + interval '3 days', now())
  on conflict (user_id) do update
    set tier = 'nomad', status = 'active', provider = 'referral',
        provider_subscription_id = 'referral_pass',
        expires_at = now() + interval '3 days', updated_at = now();
end;
$$;

revoke all on function public._grant_referral_pass(uuid) from public, anon, authenticated;

create or replace function public.record_referral(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_ref uuid;
  v_inserted int;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'reason', 'unauthenticated'); end if;
  if p_code is null or length(trim(p_code)) = 0 then return jsonb_build_object('ok', false, 'reason', 'no_code'); end if;

  select user_id into v_ref from public.referral_codes where code = upper(trim(p_code));
  if v_ref is null or v_ref = auth.uid() then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  insert into public.referrals(referrer_id, referred_id)
    values (v_ref, auth.uid())
    on conflict (referred_id) do nothing;
  get diagnostics v_inserted = row_count;

  -- Give-get: only on the first successful link (re-submits are no-ops).
  if v_inserted = 1 then
    perform public._grant_referral_pass(auth.uid());
    perform public._grant_referral_pass(v_ref);
    -- Tell the referrer their invite landed (best-effort).
    perform net.http_post(
      url := 'https://hykhcatdsydtdhtgwrrb.supabase.co/functions/v1/send-push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', 'rp_a7Fq2Lx9Zk3Nd8Ub'),
      body := jsonb_build_object('user_id', v_ref, 'title', 'Your invite landed 🎉',
        'body', 'A friend joined with your code — you both get 3 days of Routter perks.')
    );
    return jsonb_build_object('ok', true, 'rewarded', true, 'pass_days', 3);
  end if;

  return jsonb_build_object('ok', true, 'rewarded', false);
end;
$$;
revoke execute on function public.record_referral(text) from public, anon;
grant execute on function public.record_referral(text) to authenticated;

-- ---------- 2) scheduled push nudges ----------
-- Saturday 02:00 UTC = 09:00 Asia/Bangkok — "plan your day" nudge.
select cron.schedule(
  'push-weekend-nudge', '0 2 * * 6',
  $$select net.http_post(
      url := 'https://hykhcatdsydtdhtgwrrb.supabase.co/functions/v1/push-nudges',
      headers := jsonb_build_object('Content-Type','application/json','x-push-secret','rp_a7Fq2Lx9Zk3Nd8Ub'),
      body := jsonb_build_object('mode','weekend'))$$
);

-- Daily 11:00 UTC = 18:00 Asia/Bangkok — remind routes generated but never started.
select cron.schedule(
  'push-stale-route', '0 11 * * *',
  $$select net.http_post(
      url := 'https://hykhcatdsydtdhtgwrrb.supabase.co/functions/v1/push-nudges',
      headers := jsonb_build_object('Content-Type','application/json','x-push-secret','rp_a7Fq2Lx9Zk3Nd8Ub'),
      body := jsonb_build_object('mode','stale_route'))$$
);
