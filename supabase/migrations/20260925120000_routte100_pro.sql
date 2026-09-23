-- Routte 100 get Pro through the closed loop.
--
-- The Routte 100 use Routte for real from 1 October until launch, and free
-- accounts stop at 3 routes a month — they would hit the wall in their first
-- week. So an invitation carries Pro: when an admin marks a sign-up 'invited',
-- the account with that email gets Pro until 1 Dec 2026 (Bangkok), and anyone
-- invited before they have an account gets it the moment they sign up.
--
-- Provider 'routte100' marks the grant. It never replaces a paying
-- subscription, and a paid-store event (an App Store expiry, a Stripe
-- cancellation) can't wipe it early — see protect_granted_pro below.

create or replace function public._grant_routte100_pro(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_until constant timestamptz := '2026-12-01 00:00:00+07';
  v_existing public.user_subscriptions%rowtype;
begin
  if now() >= v_until then return; end if;
  select * into v_existing from public.user_subscriptions where user_id = p_user;
  -- A member already paying for Pro keeps their own subscription.
  if found and v_existing.provider in ('apple', 'stripe') and v_existing.status = 'active'
     and v_existing.tier = 'pro' and (v_existing.expires_at is null or v_existing.expires_at > now()) then
    return;
  end if;
  insert into public.user_subscriptions (user_id, tier, status, provider, provider_subscription_id, expires_at, updated_at)
  values (p_user, 'pro', 'active', 'routte100', 'routte100', v_until, now())
  on conflict (user_id) do update
    set tier = 'pro', status = 'active', provider = 'routte100',
        provider_subscription_id = 'routte100', expires_at = v_until, updated_at = now();
end;
$$;

create or replace function public._revoke_routte100_pro(p_user uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.user_subscriptions
     set tier = 'free', status = 'inactive', expires_at = null, updated_at = now()
   where user_id = p_user and provider = 'routte100';
$$;

revoke all on function public._grant_routte100_pro(uuid) from public, anon, authenticated;
revoke all on function public._revoke_routte100_pro(uuid) from public, anon, authenticated;

-- Invite / un-invite in admin → grant / revoke for the matching account.
create or replace function public.routte100_on_signup_status()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare v_user uuid;
begin
  select id into v_user from auth.users where lower(email) = lower(new.email) limit 1;
  if v_user is null then return new; end if;
  if new.status = 'invited' and (tg_op = 'INSERT' or old.status is distinct from 'invited') then
    perform public._grant_routte100_pro(v_user);
  elsif tg_op = 'UPDATE' and old.status = 'invited' and new.status <> 'invited' then
    perform public._revoke_routte100_pro(v_user);
  end if;
  return new;
end;
$$;

drop trigger if exists routte100_grant on public.early_access_signups;
create trigger routte100_grant
  after insert or update of status on public.early_access_signups
  for each row execute function public.routte100_on_signup_status();

-- Invited before they had an account → grant when the account appears.
create or replace function public.routte100_on_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if new.email is not null and exists (
    select 1 from public.early_access_signups s
     where lower(s.email) = lower(new.email) and s.status = 'invited'
  ) then
    perform public._grant_routte100_pro(new.id);
  end if;
  return new;
exception when others then
  -- Never let this block a sign-up.
  return new;
end;
$$;

drop trigger if exists routte100_on_auth_user on auth.users;
create trigger routte100_on_auth_user
  after insert or update of email on auth.users
  for each row execute function public.routte100_on_new_user();

-- A paid-store event must not end a granted Pro early. The App Store webhook
-- writes free/inactive on EXPIRATION and Stripe on cancellation — both would
-- otherwise wipe a tester whose old sandbox subscription happens to lapse.
-- An upgrade to a real paid Pro still goes through.
create or replace function public.protect_granted_pro()
returns trigger
language plpgsql
as $$
begin
  if old.provider = 'routte100' and old.status = 'active' and old.expires_at > now()
     and new.provider is distinct from 'routte100'
     and not (new.status = 'active' and new.tier = 'pro') then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_granted_pro on public.user_subscriptions;
create trigger protect_granted_pro
  before update on public.user_subscriptions
  for each row execute function public.protect_granted_pro();

-- Admin view: for each sign-up, is there an account yet, and is Pro on?
create or replace function public.admin_routte100_accounts()
returns table (email text, has_account boolean, pro_until timestamptz, provider text)
language sql
stable
security definer
set search_path = public, auth
as $$
  select s.email,
         u.id is not null,
         case when us.status = 'active' and us.tier = 'pro' and (us.expires_at is null or us.expires_at > now())
              then coalesce(us.expires_at, 'infinity'::timestamptz) end,
         us.provider
    from public.early_access_signups s
    left join auth.users u on lower(u.email) = lower(s.email)
    left join public.user_subscriptions us on us.user_id = u.id
   where public.has_role(auth.uid(), 'admin');
$$;
revoke all on function public.admin_routte100_accounts() from public, anon;
grant execute on function public.admin_routte100_accounts() to authenticated;

-- Backfill anyone already invited who already has an account.
do $$
declare r record;
begin
  for r in select u.id from public.early_access_signups s
             join auth.users u on lower(u.email) = lower(s.email)
            where s.status = 'invited'
  loop
    perform public._grant_routte100_pro(r.id);
  end loop;
end $$;
