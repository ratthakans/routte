-- Phase 4 — data-buyer lead capture (the "sell data" front door).
-- Public /data page → request_data_access() → admin triages in Market Intel.

create table if not exists public.data_access_requests (
  id           uuid primary key default gen_random_uuid(),
  org          text not null,
  contact_name text,
  email        text not null,
  use_case     text,
  plan         text,                       -- 'snapshot' | 'trends' | 'api'
  cities       text[],
  status       text not null default 'new', -- new | contacted | closed
  created_at   timestamptz not null default now()
);

alter table public.data_access_requests enable row level security;
-- deny-by-default: no direct policies. Writes go through the RPC below;
-- reads go through list_data_access_requests() (admin-gated).

-- Public insert (anon can request from the marketing page), validated + clamped.
create or replace function public.request_data_access(
  p_org text, p_email text,
  p_contact text default null, p_use_case text default null,
  p_plan text default null, p_cities text[] default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v_id uuid;
begin
  if coalesce(btrim(p_org), '') = '' then raise exception 'org_required'; end if;
  if p_email is null or p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'email_invalid'; end if;

  insert into public.data_access_requests (org, email, contact_name, use_case, plan, cities)
  values (
    left(btrim(p_org), 200),
    left(btrim(p_email), 200),
    left(btrim(coalesce(p_contact, '')), 120),
    left(btrim(coalesce(p_use_case, '')), 1000),
    case when p_plan in ('snapshot','trends','api') then p_plan else null end,
    p_cities
  )
  returning id into v_id;

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

revoke all on function public.request_data_access(text, text, text, text, text, text[]) from public;
grant execute on function public.request_data_access(text, text, text, text, text, text[]) to anon, authenticated;

-- Admin triage list.
create or replace function public.list_data_access_requests()
returns setof public.data_access_requests
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query select * from public.data_access_requests order by created_at desc limit 500;
end;
$$;

revoke all on function public.list_data_access_requests() from public;
grant execute on function public.list_data_access_requests() to authenticated;
