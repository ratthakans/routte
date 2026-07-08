-- Support chat: two-way member/merchant <-> admin messaging.
-- Snapshot of the schema that was applied live via the Management API on
-- 2026-07-07 (commit c1e356e) but never captured as a migration file —
-- recorded here so a fresh environment reproduces production.

create table if not exists public.support_threads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  app text not null default 'member',
  status text not null default 'open',
  last_message_at timestamptz not null default now(),
  unread_admin boolean not null default false,
  unread_user boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.support_threads(id) on delete cascade,
  sender_id uuid not null,
  from_admin boolean not null default false,
  body text not null,
  created_at timestamptz not null default now()
);

alter table public.support_threads enable row level security;
alter table public.support_messages enable row level security;

drop policy if exists sup_threads_sel on public.support_threads;
create policy sup_threads_sel on public.support_threads for select
  using (user_id = auth.uid() or has_role(auth.uid(), 'admin'::app_role));
drop policy if exists sup_threads_upd on public.support_threads;
create policy sup_threads_upd on public.support_threads for update
  using (user_id = auth.uid() or has_role(auth.uid(), 'admin'::app_role));
drop policy if exists sup_msgs_sel on public.support_messages;
create policy sup_msgs_sel on public.support_messages for select
  using (has_role(auth.uid(), 'admin'::app_role) or exists (
    select 1 from public.support_threads t
    where t.id = support_messages.thread_id and t.user_id = auth.uid()));

CREATE OR REPLACE FUNCTION public.support_send(p_body text, p_app text DEFAULT 'member'::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_uid uuid := auth.uid(); v_thread uuid; v_app text := case when p_app='merchant' then 'merchant' else 'member' end;
begin
  if v_uid is null then raise exception 'unauthenticated'; end if;
  if char_length(coalesce(p_body,'')) < 1 then raise exception 'empty'; end if;
  select id into v_thread from public.support_threads
    where user_id=v_uid and app=v_app and status='open' order by created_at desc limit 1;
  if v_thread is null then
    insert into public.support_threads(user_id, app) values (v_uid, v_app) returning id into v_thread;
  end if;
  insert into public.support_messages(thread_id, sender_id, from_admin, body)
    values (v_thread, v_uid, false, left(p_body,4000));
  update public.support_threads set last_message_at=now(), unread_admin=true, unread_user=false, status='open' where id=v_thread;
  return v_thread;
end $function$

;

CREATE OR REPLACE FUNCTION public.support_reply(p_thread_id uuid, p_body text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.has_role(auth.uid(),'admin') then raise exception 'forbidden'; end if;
  if char_length(coalesce(p_body,'')) < 1 then raise exception 'empty'; end if;
  insert into public.support_messages(thread_id, sender_id, from_admin, body)
    values (p_thread_id, auth.uid(), true, left(p_body,4000));
  update public.support_threads set last_message_at=now(), unread_user=true, unread_admin=false where id=p_thread_id;
end $function$

;

CREATE OR REPLACE FUNCTION public.support_mark_read(p_thread_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if public.has_role(auth.uid(),'admin') then
    update public.support_threads set unread_admin=false where id=p_thread_id;
  else
    update public.support_threads set unread_user=false where id=p_thread_id and user_id=auth.uid();
  end if;
end $function$

;

-- Realtime for live chat updates
do $$ begin
  alter publication supabase_realtime add table public.support_threads;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.support_messages;
exception when duplicate_object then null; end $$;
