-- Sprint B — close the merchant claim dead-end. If a venue isn't in `pois`
-- yet (most Google-sourced venues aren't), the register flow used to just say
-- "Ask Routte to add your venue" with no path. Now they can request it; admin
-- turns the request into a POI + claim.

create table if not exists public.venue_requests (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid(),
  name        text not null,
  address     text,
  city        text,
  google_url  text,
  note        text,
  status      text not null default 'new',   -- new | added | rejected
  created_at  timestamptz not null default now()
);
alter table public.venue_requests enable row level security;

-- A merchant may read the requests they submitted (to see status).
drop policy if exists "Own venue requests readable" on public.venue_requests;
create policy "Own venue requests readable" on public.venue_requests
  for select using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

create or replace function public.request_venue(
  p_name text, p_address text default null, p_city text default null,
  p_google_url text default null, p_note text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if coalesce(btrim(p_name), '') = '' then raise exception 'name_required'; end if;
  insert into public.venue_requests (user_id, name, address, city, google_url, note)
  values (auth.uid(), left(btrim(p_name), 200), left(btrim(coalesce(p_address, '')), 300),
          left(btrim(coalesce(p_city, '')), 120), left(btrim(coalesce(p_google_url, '')), 500),
          left(btrim(coalesce(p_note, '')), 1000))
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;
revoke all on function public.request_venue(text, text, text, text, text) from public;
grant execute on function public.request_venue(text, text, text, text, text) to authenticated;

create or replace function public.list_venue_requests()
returns setof public.venue_requests
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query select * from public.venue_requests order by created_at desc limit 500;
end;
$$;
revoke all on function public.list_venue_requests() from public;
grant execute on function public.list_venue_requests() to authenticated;
