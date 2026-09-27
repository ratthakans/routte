-- Launch night, end to end (routte.to/launch → Admin → the door).
--
-- 1. Each registration gets a private check-in code. The ticket's QR is
--    https://routte.to/launch?t=<code>: a phone camera opens the ticket, the
--    door scanner checks the guest in. Ticket numbers are sequential and
--    guessable, so they are never enough on their own.
-- 2. launch_ticket(code) lets the ticket page show where the request stands
--    (requested → confirmed / waitlist / declined → checked in) on any device
--    that holds the code — no email needed for a guest to know.
-- 3. launch_events holds what the page shows once decided: seats, doors and
--    start time, programme, dress, getting there. Until `published`, the page
--    keeps saying "coming soon".
-- 4. launch_check_in(code) is the door: admin only, one call, tells staff
--    exactly what to do (welcome / already in / not confirmed / unknown).
begin;

create extension if not exists pgcrypto;

alter table public.launch_registrations
  add column if not exists checkin_code text,
  add column if not exists checked_in_at timestamptz;
update public.launch_registrations
   set checkin_code = encode(gen_random_bytes(8), 'hex')
 where checkin_code is null;
alter table public.launch_registrations
  alter column checkin_code set default encode(gen_random_bytes(8), 'hex'),
  alter column checkin_code set not null;
create unique index if not exists idx_launch_reg_code on public.launch_registrations (checkin_code);

create table if not exists public.launch_events (
  event       text primary key,
  capacity    int check (capacity is null or capacity between 1 and 5000),
  doors_at    timestamptz,
  starts_at   timestamptz,
  programme   text[] not null default '{}',
  dress       text check (dress is null or char_length(dress) <= 300),
  travel      text check (travel is null or char_length(travel) <= 600),
  published   boolean not null default false,
  updated_at  timestamptz not null default now()
);
insert into public.launch_events (event) values ('cm-2026') on conflict do nothing;
alter table public.launch_events enable row level security;
drop policy if exists "Launch details readable" on public.launch_events;
create policy "Launch details readable" on public.launch_events for select to anon, authenticated using (true);
drop policy if exists "Admins edit launch details" on public.launch_events;
create policy "Admins edit launch details" on public.launch_events for update to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
grant select on public.launch_events to anon, authenticated;
grant update on public.launch_events to authenticated;

-- Registration now hands back the code — only to the person who just
-- registered. A repeat registration with the same email returns the ticket
-- number but not the code: typing someone's email must not yield their
-- door pass.
create or replace function public.register_launch(
  p_name text, p_email text, p_phone text default null, p_role text default 'guest',
  p_company text default null, p_lang text default 'th', p_ref text default null,
  p_event text default 'cm-2026'
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_name  text := btrim(coalesce(p_name, ''));
  v_no    int;
  v_code  text;
begin
  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then
    raise exception 'invalid_email' using errcode = '22023';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;
  if p_event <> 'cm-2026' then
    raise exception 'unknown_event' using errcode = '22023';
  end if;

  select ticket_no into v_no from public.launch_registrations
   where event = p_event and lower(email) = v_email;
  if found then
    return jsonb_build_object('ticket_no', v_no, 'already', true);
  end if;

  perform pg_advisory_xact_lock(hashtext('launch_registrations:' || p_event));
  select coalesce(max(ticket_no), 0) + 1 into v_no from public.launch_registrations where event = p_event;

  insert into public.launch_registrations (event, ticket_no, full_name, email, phone, role, company, lang, ref)
  values (
    p_event, v_no, v_name, v_email,
    nullif(left(btrim(coalesce(p_phone, '')), 40), ''),
    case when p_role in ('guest', 'local', 'venue', 'creator', 'press', 'partner') then p_role else 'guest' end,
    nullif(left(btrim(coalesce(p_company, '')), 120), ''),
    case when p_lang = 'en' then 'en' else 'th' end,
    nullif(left(btrim(coalesce(p_ref, '')), 60), '')
  )
  on conflict (event, lower(email)) do nothing
  returning checkin_code into v_code;

  if v_code is null then  -- lost a race with the same email
    select ticket_no into v_no from public.launch_registrations where event = p_event and lower(email) = v_email;
    return jsonb_build_object('ticket_no', v_no, 'already', true);
  end if;
  return jsonb_build_object('ticket_no', v_no, 'already', false, 'code', v_code, 'status', 'requested');
end;
$$;
revoke all on function public.register_launch(text, text, text, text, text, text, text, text) from public;
grant execute on function public.register_launch(text, text, text, text, text, text, text, text) to anon, authenticated;

-- The ticket, for whoever holds its code.
create or replace function public.launch_ticket(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'ticket_no', r.ticket_no, 'name', r.full_name, 'status', r.status,
    'checked_in_at', r.checked_in_at, 'lang', r.lang)
    from public.launch_registrations r
   where r.checkin_code = lower(btrim(coalesce(p_code, '')))
     and char_length(btrim(coalesce(p_code, ''))) = 16;
$$;
revoke all on function public.launch_ticket(text) from public;
grant execute on function public.launch_ticket(text) to anon, authenticated;

-- The door. p_force lets staff let in someone not (yet) confirmed, deliberately.
create or replace function public.launch_check_in(p_code text, p_force boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare r public.launch_registrations%rowtype;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'not_admin'; end if;
  select * into r from public.launch_registrations
   where checkin_code = lower(btrim(coalesce(p_code, ''))) for update;
  if not found then return jsonb_build_object('result', 'not_found'); end if;
  if r.status = 'checked_in' then
    return jsonb_build_object('result', 'already', 'ticket_no', r.ticket_no, 'name', r.full_name,
                              'role', r.role, 'company', r.company, 'checked_in_at', r.checked_in_at);
  end if;
  if r.status <> 'confirmed' and not p_force then
    return jsonb_build_object('result', 'not_confirmed', 'status', r.status, 'ticket_no', r.ticket_no,
                              'name', r.full_name, 'role', r.role, 'company', r.company);
  end if;
  update public.launch_registrations
     set status = 'checked_in', checked_in_at = now(), updated_at = now()
   where id = r.id;
  return jsonb_build_object('result', 'ok', 'ticket_no', r.ticket_no, 'name', r.full_name,
                            'role', r.role, 'company', r.company, 'was', r.status);
end;
$$;
revoke all on function public.launch_check_in(text, boolean) from public, anon;
grant execute on function public.launch_check_in(text, boolean) to authenticated;

commit;
