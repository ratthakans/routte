-- Sprint A — (1) Landing waitlist (fix the app-only web dead-end)
--           (2) data-lead status transitions (admin triage was read-only)

-- ── 1. Waitlist ─────────────────────────────────────────────────────────────
create table if not exists public.waitlist (
  id         uuid primary key default gen_random_uuid(),
  email      text not null,
  platform   text,                 -- 'ios' | 'android' | 'web' | null
  ref        text,                 -- referral code carried from the URL
  created_at timestamptz not null default now(),
  unique (email)
);
alter table public.waitlist enable row level security;  -- deny by default; RPC only

create or replace function public.join_waitlist(p_email text, p_platform text default null, p_ref text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_email is null or p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'email_invalid';
  end if;
  insert into public.waitlist (email, platform, ref)
  values (left(btrim(p_email), 200),
          case when p_platform in ('ios','android','web') then p_platform else null end,
          left(btrim(coalesce(p_ref, '')), 60))
  on conflict (email) do update set platform = coalesce(excluded.platform, waitlist.platform),
                                    ref = coalesce(waitlist.ref, excluded.ref);
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.join_waitlist(text, text, text) from public;
grant execute on function public.join_waitlist(text, text, text) to anon, authenticated;

create or replace function public.list_waitlist()
returns setof public.waitlist
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query select * from public.waitlist order by created_at desc limit 1000;
end;
$$;
revoke all on function public.list_waitlist() from public;
grant execute on function public.list_waitlist() to authenticated;

-- ── 2. Data-lead status update (admin) ──────────────────────────────────────
create or replace function public.update_data_access_status(p_id uuid, p_status text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if p_status not in ('new','contacted','closed') then raise exception 'bad_status'; end if;
  update public.data_access_requests set status = p_status where id = p_id;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.update_data_access_status(uuid, text) from public;
grant execute on function public.update_data_access_status(uuid, text) to authenticated;
