-- Business registration now asks what kind of business it is. Store the choice
-- on the venue request so the admin creates the right kind of POI.

alter table public.venue_requests add column if not exists venue_type text;  -- 'activity' | 'place' | 'restaurant'

-- Drop the old 5-arg version so PostgREST doesn't hit an overload ambiguity.
drop function if exists public.request_venue(text, text, text, text, text);

create or replace function public.request_venue(
  p_name text, p_address text default null, p_city text default null,
  p_google_url text default null, p_note text default null, p_type text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if coalesce(btrim(p_name), '') = '' then raise exception 'name_required'; end if;
  insert into public.venue_requests (user_id, name, address, city, google_url, note, venue_type)
  values (auth.uid(), left(btrim(p_name), 200), left(btrim(coalesce(p_address, '')), 300),
          left(btrim(coalesce(p_city, '')), 120), left(btrim(coalesce(p_google_url, '')), 500),
          left(btrim(coalesce(p_note, '')), 1000),
          case when p_type in ('activity','place','restaurant') then p_type else null end)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;
revoke all on function public.request_venue(text, text, text, text, text, text) from public;
grant execute on function public.request_venue(text, text, text, text, text, text) to authenticated;
