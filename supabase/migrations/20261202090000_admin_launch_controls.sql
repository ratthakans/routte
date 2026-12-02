-- Launch controls for the admin back-office, so nobody has to run raw SQL to
-- open the member app, edit who gets in early, switch the sample catalogue,
-- retire old builds or grant the demo role. Every function is admin-only.

-- app_min_versions predates the repo's migrations (it was created by hand).
-- Record it so a fresh database has it too. No-op on production.
create table if not exists public.app_min_versions (
  app text primary key check (app in ('member', 'merchant')),
  min_build integer not null default 1,
  message text,
  updated_at timestamptz not null default now()
);
insert into public.app_min_versions (app, min_build) values ('member', 1), ('merchant', 1)
  on conflict (app) do nothing;

create or replace function public._require_admin()
 returns void
 language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.has_role(auth.uid(), 'admin'::public.app_role) then
    raise exception 'admin only' using errcode = '42501';
  end if;
end $$;
revoke all on function public._require_admin() from public, anon, authenticated;

create or replace function public.admin_get_launch()
 returns jsonb
 language plpgsql stable security definer set search_path = public, auth as $$
declare v jsonb;
begin
  perform public._require_admin();
  select jsonb_build_object(
    'member_open', l.member_open,
    'closed_title', l.closed_title,
    'closed_message', l.closed_message,
    'preview_catalogue', coalesce((select enabled from public.app_flags where key = 'preview_catalogue'), false),
    'min_builds', coalesce((select jsonb_agg(jsonb_build_object('app', m.app, 'min_build', m.min_build, 'message', m.message, 'updated_at', m.updated_at) order by m.app) from public.app_min_versions m), '[]'::jsonb),
    'allowlist', coalesce((select jsonb_agg(jsonb_build_object('email', a.email, 'note', a.note, 'created_at', a.created_at) order by a.created_at desc) from public.launch_allowlist a), '[]'::jsonb),
    'demo_users', coalesce((select jsonb_agg(jsonb_build_object('user_id', r.user_id, 'email', u.email) order by u.email) from public.user_roles r join auth.users u on u.id = r.user_id where r.role = 'demo'::public.app_role), '[]'::jsonb)
  ) into v
  from public.app_launch l where l.id;
  return v;
end $$;

create or replace function public.admin_set_launch(p_member_open boolean, p_closed_title text, p_closed_message text)
 returns void
 language plpgsql security definer set search_path = public as $$
begin
  perform public._require_admin();
  update public.app_launch
     set member_open = coalesce(p_member_open, member_open),
         closed_title = nullif(btrim(p_closed_title), ''),
         closed_message = nullif(btrim(p_closed_message), ''),
         updated_at = now()
   where id;
end $$;

create or replace function public.admin_allowlist_add(p_email text, p_note text)
 returns void
 language plpgsql security definer set search_path = public as $$
declare v_email text := lower(btrim(p_email));
begin
  perform public._require_admin();
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'invalid email';
  end if;
  insert into public.launch_allowlist (email, note) values (v_email, nullif(btrim(p_note), ''))
    on conflict (email) do update set note = excluded.note;
end $$;

create or replace function public.admin_allowlist_remove(p_email text)
 returns void
 language plpgsql security definer set search_path = public as $$
begin
  perform public._require_admin();
  delete from public.launch_allowlist where email = lower(btrim(p_email));
end $$;

create or replace function public.admin_set_preview_catalogue(p_enabled boolean)
 returns void
 language plpgsql security definer set search_path = public as $$
begin
  perform public._require_admin();
  update public.app_flags set enabled = p_enabled, updated_at = now() where key = 'preview_catalogue';
end $$;

create or replace function public.admin_set_min_build(p_app text, p_min_build integer, p_message text)
 returns void
 language plpgsql security definer set search_path = public as $$
begin
  perform public._require_admin();
  if p_app not in ('member', 'merchant') then raise exception 'unknown app'; end if;
  if p_min_build is null or p_min_build < 1 then raise exception 'min_build must be 1 or more'; end if;
  insert into public.app_min_versions (app, min_build, message, updated_at)
    values (p_app, p_min_build, nullif(btrim(p_message), ''), now())
    on conflict (app) do update set min_build = excluded.min_build, message = excluded.message, updated_at = now();
end $$;

create or replace function public.admin_set_demo_role(p_email text, p_on boolean)
 returns void
 language plpgsql security definer set search_path = public, auth as $$
declare v_user uuid;
begin
  perform public._require_admin();
  select id into v_user from auth.users where lower(email) = lower(btrim(p_email));
  if v_user is null then raise exception 'no account with that email'; end if;
  if p_on then
    insert into public.user_roles (user_id, role) values (v_user, 'demo'::public.app_role) on conflict do nothing;
  else
    delete from public.user_roles where user_id = v_user and role = 'demo'::public.app_role;
  end if;
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'admin_get_launch()', 'admin_set_launch(boolean, text, text)',
    'admin_allowlist_add(text, text)', 'admin_allowlist_remove(text)',
    'admin_set_preview_catalogue(boolean)', 'admin_set_min_build(text, integer, text)',
    'admin_set_demo_role(text, boolean)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
