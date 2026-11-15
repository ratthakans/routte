-- Member launch gate. The backend runs for everyone, but the member app only
-- lets in the people on the list until the switch is flipped at launch:
--   update public.app_launch set member_open = true;
-- On the list: admins, demo accounts, Routte 100 invites, and any email in
-- public.launch_allowlist (e.g. the App Review account).

create table if not exists public.app_launch (
  id boolean primary key default true check (id),
  member_open boolean not null default false,
  closed_title text,
  closed_message text,
  updated_at timestamptz not null default now()
);
insert into public.app_launch (id) values (true) on conflict (id) do nothing;
alter table public.app_launch enable row level security;
-- No policies: read only through member_access(); written by admins in SQL.

create table if not exists public.launch_allowlist (
  email text primary key check (email = lower(email)),
  note text,
  created_at timestamptz not null default now()
);
alter table public.launch_allowlist enable row level security;

create or replace function public.member_access()
 returns jsonb
 language plpgsql stable security definer set search_path = public, auth as $$
declare
  v_launch public.app_launch;
  v_email text;
  v_allowed boolean := false;
begin
  select * into v_launch from public.app_launch where id;
  if v_launch.member_open is distinct from false then
    return jsonb_build_object('open', true);
  end if;

  if auth.uid() is not null then
    select lower(email) into v_email from auth.users where id = auth.uid();
    v_allowed :=
      exists (select 1 from public.user_roles
               where user_id = auth.uid() and role in ('admin'::public.app_role, 'demo'::public.app_role))
      or exists (select 1 from public.early_access_signups
                  where lower(email) = v_email and status = 'invited')
      or exists (select 1 from public.launch_allowlist where email = v_email);
  end if;

  return jsonb_build_object(
    'open', v_allowed,
    'title', v_launch.closed_title,
    'message', v_launch.closed_message
  );
end $$;

revoke all on function public.member_access() from public;
grant execute on function public.member_access() to anon, authenticated;
