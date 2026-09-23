-- Launch night invitations — routte.to/launch.
--
-- One row per guest per event. `event` keeps it per city, since Routte opens
-- one city at a time: Chiang Mai is 'cm-2026', the next city gets its own key.
--
-- The public can only register, through register_launch(), which hands back a
-- ticket number and nothing else — the list is never readable from the site.
-- A registration is a request: seats are limited, so admins confirm or
-- waitlist each guest before the night.

create table if not exists public.launch_registrations (
  id          uuid primary key default gen_random_uuid(),
  event       text not null default 'cm-2026' check (char_length(event) <= 40),
  ticket_no   int  not null,
  full_name   text not null check (char_length(btrim(full_name)) between 2 and 120),
  email       text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  phone       text check (phone is null or char_length(phone) <= 40),
  role        text not null default 'guest'
              check (role in ('guest', 'local', 'venue', 'creator', 'press', 'partner')),
  company     text check (company is null or char_length(company) <= 120),
  lang        text not null default 'th' check (lang in ('th', 'en')),
  ref         text check (ref is null or char_length(ref) <= 60),
  status      text not null default 'requested'
              check (status in ('requested', 'confirmed', 'waitlist', 'declined', 'checked_in')),
  admin_note  text check (admin_note is null or char_length(admin_note) <= 500),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index if not exists idx_launch_reg_email on public.launch_registrations (event, lower(email));
create unique index if not exists idx_launch_reg_ticket on public.launch_registrations (event, ticket_no);

alter table public.launch_registrations enable row level security;

-- No public policy at all: registering goes through the function below.
drop policy if exists "Admins read launch registrations" on public.launch_registrations;
create policy "Admins read launch registrations" on public.launch_registrations
  for select to authenticated using (public.has_role(auth.uid(), 'admin'));
drop policy if exists "Admins update launch registrations" on public.launch_registrations;
create policy "Admins update launch registrations" on public.launch_registrations
  for update to authenticated using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

-- Register (or re-open) a ticket. Registering twice with the same email returns
-- the same ticket number rather than a second seat — and never reveals the
-- name or anything else already on file.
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

  -- Serialise numbering so two people never share a ticket number.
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
  on conflict (event, lower(email)) do nothing;

  if not found then  -- lost a race with the same email
    select ticket_no into v_no from public.launch_registrations where event = p_event and lower(email) = v_email;
    return jsonb_build_object('ticket_no', v_no, 'already', true);
  end if;
  return jsonb_build_object('ticket_no', v_no, 'already', false);
end;
$$;

revoke all on function public.register_launch(text, text, text, text, text, text, text, text) from public;
grant execute on function public.register_launch(text, text, text, text, text, text, text, text) to anon, authenticated;
