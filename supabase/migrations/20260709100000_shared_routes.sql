-- Public route sharing: a member shares a generated route → we snapshot it
-- into shared_routes and hand back routte.to/r/<id>, a page anyone can open
-- WITHOUT an account (the app's only viral loop). Snapshot, not a live
-- reference, so the link keeps working even if the owner regenerates or
-- deletes their copy.

create table if not exists public.shared_routes (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users(id) on delete cascade,
  name text not null,
  city text not null,
  payload jsonb not null,
  views int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists shared_routes_creator_idx on public.shared_routes(created_by, created_at);

alter table public.shared_routes enable row level security;

-- No direct table access from clients at all — reads and writes both go
-- through the RPCs below (the read RPC also counts views; direct anon
-- SELECT would expose created_by).
drop policy if exists shared_routes_own_sel on public.shared_routes;
create policy shared_routes_own_sel on public.shared_routes for select
  using (created_by = auth.uid());

-- Share (auth required, rate-limited, payload capped).
create or replace function public.share_route(p_name text, p_city text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_allowed boolean;
  v_id uuid;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'reason', 'unauthenticated');
  end if;
  if p_name is null or length(trim(p_name)) = 0 or p_payload is null then
    return jsonb_build_object('ok', false, 'reason', 'bad_input');
  end if;
  -- A generated route payload is ~10-40KB; anything huge is abuse.
  if pg_column_size(p_payload) > 200000 then
    return jsonb_build_object('ok', false, 'reason', 'too_large');
  end if;

  select allowed into v_allowed
    from public.consume_rate_limit('share_route:' || auth.uid()::text, 20, 3600);
  if not v_allowed then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end if;

  insert into public.shared_routes(created_by, name, city, payload)
    values (auth.uid(), left(trim(p_name), 120), left(coalesce(p_city, ''), 120), p_payload)
    returning id into v_id;

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

-- Open a shared route (anon allowed — this powers the public /r/:id page).
create or replace function public.get_shared_route(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_row public.shared_routes%rowtype;
begin
  select * into v_row from public.shared_routes where id = p_id;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  update public.shared_routes set views = views + 1 where id = p_id;
  return jsonb_build_object(
    'ok', true,
    'name', v_row.name,
    'city', v_row.city,
    'payload', v_row.payload,
    'views', v_row.views + 1,
    'created_at', v_row.created_at
  );
end;
$$;

revoke all on function public.share_route(text, text, jsonb) from public;
grant execute on function public.share_route(text, text, jsonb) to authenticated;
revoke all on function public.get_shared_route(uuid) from public;
grant execute on function public.get_shared_route(uuid) to anon, authenticated;
