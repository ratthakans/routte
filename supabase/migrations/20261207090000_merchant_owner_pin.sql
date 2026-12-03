-- Merchant app F5: staff access. NOT APPLIED — waits for the user's go.
--
-- A venue's staff share the owner's sign-in on the counter phone. An owner PIN keeps the owner-only things
-- owner-only: payout bank details (read and write) and account deletion are enforced here; the app also hides
-- Money and Settings behind it. Today and the fallback redeem stay open to staff.
--
-- * Setting or changing the PIN needs a password sign-in from the last 5 minutes (JWT `amr`), so staff holding
--   an already signed-in phone can't set or replace it. This is also how a forgotten PIN is replaced.
-- * Verifying returns {ok:false,...} instead of raising, so the attempt counter and the audit row survive.
-- * An unlock lasts 5 minutes and belongs to one sign-in session (`session_id`), not to every phone.
-- * No PIN set → nothing changes for anyone.

create table if not exists public.poi_owner_pins (
  poi_id uuid primary key references public.pois(id) on delete cascade,
  pin_hash text not null,
  set_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
create table if not exists public.poi_owner_unlocks (
  poi_id uuid not null references public.pois(id) on delete cascade,
  session_id text not null,
  unlocked_until timestamptz not null,
  primary key (poi_id, session_id)
);
-- No policies: only the functions below read or write these.
alter table public.poi_owner_pins enable row level security;
alter table public.poi_owner_unlocks enable row level security;
revoke all on public.poi_owner_pins, public.poi_owner_unlocks from anon, authenticated;

-- ---------------------------------------------------------------- helpers
create or replace function public._owner_session() returns text
 language sql stable set search_path = public as $$ select coalesce(auth.jwt() ->> 'session_id', '') $$;
revoke all on function public._owner_session() from public, anon, authenticated;

create or replace function public._fresh_password_signin() returns boolean
 language sql stable set search_path = public as $$
  select exists (
    select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) a
     where a ->> 'method' = 'password'
       and to_timestamp((a ->> 'timestamp')::bigint) > now() - interval '5 minutes')
$$;
revoke all on function public._fresh_password_signin() from public, anon, authenticated;

create or replace function public._is_poi_owner(p_poi_id uuid) returns boolean
 language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (select 1 from public.pois where id = p_poi_id and claimed_by = auth.uid())
$$;
revoke all on function public._is_poi_owner(uuid) from public, anon;
grant execute on function public._is_poi_owner(uuid) to authenticated;

-- True when no PIN protects the venue, or this sign-in session entered it in the last 5 minutes. Admins always.
create or replace function public._owner_unlocked(p_poi_id uuid) returns boolean
 language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    or not exists (select 1 from public.poi_owner_pins where poi_id = p_poi_id)
    or exists (select 1 from public.poi_owner_unlocks u
                where u.poi_id = p_poi_id and u.session_id = public._owner_session()
                  and u.session_id <> '' and u.unlocked_until > now()))
$$;
revoke all on function public._owner_unlocked(uuid) from public, anon;
grant execute on function public._owner_unlocked(uuid) to authenticated;

-- ---------------------------------------------------------------- merchant RPCs
create or replace function public.merchant_owner_pin_status(p_poi_id uuid) returns jsonb
 language plpgsql stable security definer set search_path = public as $$
begin
  if not public._is_poi_staff(p_poi_id) then raise exception 'not_staff' using errcode = '42501'; end if;
  return jsonb_build_object(
    'set', exists (select 1 from public.poi_owner_pins where poi_id = p_poi_id),
    'unlocked', public._owner_unlocked(p_poi_id));
end $$;
revoke all on function public.merchant_owner_pin_status(uuid) from public, anon;
grant execute on function public.merchant_owner_pin_status(uuid) to authenticated;

create or replace function public.merchant_set_owner_pin(p_poi_id uuid, p_pin text) returns void
 language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public._is_poi_owner(p_poi_id) then raise exception 'not_owner' using errcode = '42501'; end if;
  if not public._fresh_password_signin() then raise exception 'password_required' using errcode = '42501'; end if;
  if coalesce(p_pin, '') !~ '^[0-9]{6}$' then raise exception 'bad_pin'; end if;
  insert into public.poi_owner_pins (poi_id, pin_hash, set_by)
    values (p_poi_id, extensions.crypt(p_pin, extensions.gen_salt('bf', 10)), auth.uid())
    on conflict (poi_id) do update set pin_hash = excluded.pin_hash, set_by = excluded.set_by, updated_at = now();
  delete from public.poi_owner_unlocks where poi_id = p_poi_id;
  if public._owner_session() <> '' then
    insert into public.poi_owner_unlocks (poi_id, session_id, unlocked_until)
      values (p_poi_id, public._owner_session(), now() + interval '5 minutes');
  end if;
  delete from public.rate_limits where key = 'owner_pin:' || p_poi_id::text;
  insert into public.admin_actions (actor, action, target_kind, target_id, detail)
    values (auth.uid(), 'poi.owner_pin_set', 'poi', p_poi_id::text, '{}'::jsonb);   -- never the PIN
end $$;
revoke all on function public.merchant_set_owner_pin(uuid, text) from public, anon;
grant execute on function public.merchant_set_owner_pin(uuid, text) to authenticated;

-- 5 tries per 15 minutes per venue. Answers instead of raising on a wrong PIN: a raised error would roll back
-- the attempt counter and the audit row.
create or replace function public.merchant_verify_owner_pin(p_poi_id uuid, p_pin text) returns jsonb
 language plpgsql security definer set search_path = public, extensions as $$
declare v_hash text; v_ok boolean; v_until timestamptz := now() + interval '5 minutes';
begin
  if not public._is_poi_owner(p_poi_id) then raise exception 'not_owner' using errcode = '42501'; end if;
  select pin_hash into v_hash from public.poi_owner_pins where poi_id = p_poi_id;
  if v_hash is null then return jsonb_build_object('ok', false, 'error', 'no_pin'); end if;
  select allowed into v_ok from public.consume_rate_limit('owner_pin:' || p_poi_id::text, 5, 900);
  if not v_ok then return jsonb_build_object('ok', false, 'error', 'too_many'); end if;
  if extensions.crypt(coalesce(p_pin, ''), v_hash) <> v_hash then
    insert into public.admin_actions (actor, action, target_kind, target_id, detail)
      values (auth.uid(), 'poi.owner_pin_failed', 'poi', p_poi_id::text, '{}'::jsonb);
    return jsonb_build_object('ok', false, 'error', 'wrong_pin');
  end if;
  if public._owner_session() = '' then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  insert into public.poi_owner_unlocks (poi_id, session_id, unlocked_until)
    values (p_poi_id, public._owner_session(), v_until)
    on conflict (poi_id, session_id) do update set unlocked_until = excluded.unlocked_until;
  delete from public.poi_owner_unlocks where unlocked_until < now();
  delete from public.rate_limits where key = 'owner_pin:' || p_poi_id::text;
  return jsonb_build_object('ok', true, 'unlocked_until', v_until);
end $$;
revoke all on function public.merchant_verify_owner_pin(uuid, text) from public, anon;
grant execute on function public.merchant_verify_owner_pin(uuid, text) to authenticated;

create or replace function public.merchant_owner_lock(p_poi_id uuid) returns void
 language plpgsql security definer set search_path = public as $$
begin
  if not public._is_poi_staff(p_poi_id) then raise exception 'not_staff' using errcode = '42501'; end if;
  delete from public.poi_owner_unlocks where poi_id = p_poi_id and session_id = public._owner_session();
end $$;
revoke all on function public.merchant_owner_lock(uuid) from public, anon;
grant execute on function public.merchant_owner_lock(uuid) to authenticated;

-- Support: an owner who can't re-enter the password. Audited with a reason.
create or replace function public.admin_clear_owner_pin(p_poi_id uuid, p_reason text) returns void
 language plpgsql security definer set search_path = public as $$
begin
  perform public._require_admin();
  if length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'reason_required'; end if;
  delete from public.poi_owner_pins where poi_id = p_poi_id;
  delete from public.poi_owner_unlocks where poi_id = p_poi_id;
  insert into public.admin_actions (actor, action, target_kind, target_id, detail)
    values (auth.uid(), 'poi.owner_pin_cleared', 'poi', p_poi_id::text, jsonb_build_object('reason', btrim(p_reason)));
end $$;
revoke all on function public.admin_clear_owner_pin(uuid, text) from public, anon;
grant execute on function public.admin_clear_owner_pin(uuid, text) to authenticated;

-- A venue handed to someone else must not keep the previous owner's PIN.
create or replace function public._owner_pin_reset_on_claim_change() returns trigger
 language plpgsql security definer set search_path = public as $$
begin
  delete from public.poi_owner_pins where poi_id = new.id;
  delete from public.poi_owner_unlocks where poi_id = new.id;
  return new;
end $$;
revoke all on function public._owner_pin_reset_on_claim_change() from public, anon, authenticated;
drop trigger if exists trg_owner_pin_reset on public.pois;
create trigger trg_owner_pin_reset after update of claimed_by on public.pois
  for each row when (old.claimed_by is distinct from new.claimed_by)
  execute function public._owner_pin_reset_on_claim_change();

-- ---------------------------------------------------------------- what the PIN protects on the server
-- Bank details: reading them
drop policy if exists poi_payout_accounts_owner on public.poi_payout_accounts;
create policy poi_payout_accounts_owner on public.poi_payout_accounts for select
  using (public._is_poi_owner(poi_id) and public._owner_unlocked(poi_id));

-- … and changing them (body as in 20261205090000, plus the owner check)
create or replace function public.merchant_set_payout_account(p_poi_id uuid, p_bank text, p_account_name text, p_account_no text, p_tax_id text default null)
 returns void language plpgsql security definer set search_path = public as $$
begin
  if not public._is_poi_staff(p_poi_id) then raise exception 'not_staff' using errcode = '42501'; end if;
  if not public._owner_unlocked(p_poi_id) then raise exception 'owner_required' using errcode = '42501'; end if;
  insert into public.poi_payout_accounts (poi_id, bank, account_name, account_no, tax_id)
    values (p_poi_id, left(btrim(p_bank), 80), left(btrim(p_account_name), 120), left(btrim(p_account_no), 40), nullif(left(btrim(coalesce(p_tax_id, '')), 20), ''))
    on conflict (poi_id) do update set bank = excluded.bank, account_name = excluded.account_name,
      account_no = excluded.account_no, tax_id = excluded.tax_id, updated_at = now();
  insert into public.admin_actions (actor, action, target_kind, target_id, detail)
    values (auth.uid(), 'poi.payout_account', 'poi', p_poi_id::text, '{}'::jsonb);   -- never the numbers
end $$;

-- Account deletion: refused while the account owns a PIN-protected venue that isn't unlocked.
-- Accounts that own no venue (members) are unaffected.
create or replace function public.delete_account() returns void
 language plpgsql security definer set search_path = public, auth as $$
begin
  if exists (select 1 from public.pois p where p.claimed_by = auth.uid() and not public._owner_unlocked(p.id)) then
    raise exception 'owner_required' using errcode = '42501';
  end if;
  delete from auth.users where id = auth.uid();
end $$;
