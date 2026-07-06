-- Sprint C — paid events. Events with price > 0 showed "฿200" but rsvp_event
-- granted a free seat anyway. Now a paid event requires a Stripe checkout; the
-- webhook grants the seat. Free events are unchanged.

alter table public.event_rsvps add column if not exists paid boolean not null default false;
alter table public.event_rsvps add column if not exists payment_ref text;

-- rsvp_event: for paid events, do the eligibility/capacity checks but DON'T seat
-- the member — return payment_required so the client opens checkout.
create or replace function public.rsvp_event(p_event_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare ev public.events%rowtype; v_badges uuid[]; v_count int;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'reason', 'unauthenticated'); end if;

  select * into ev from public.events where id = p_event_id and status = 'published';
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;

  if cardinality(ev.required_badges) > 0 then
    v_badges := public.effective_badges(auth.uid());
    if not (ev.required_badges && v_badges) then
      return jsonb_build_object('ok', false, 'reason', 'locked');
    end if;
  end if;

  if ev.capacity is not null then
    select count(*) into v_count from public.event_rsvps
      where event_id = p_event_id and status = 'going' and user_id <> auth.uid();
    if v_count >= ev.capacity then
      return jsonb_build_object('ok', false, 'reason', 'full');
    end if;
  end if;

  if ev.price > 0 then
    -- already have a paid seat? treat as success (idempotent re-tap)
    if exists (select 1 from public.event_rsvps where event_id = p_event_id and user_id = auth.uid() and status = 'going') then
      return jsonb_build_object('ok', true, 'price', ev.price);
    end if;
    return jsonb_build_object('ok', false, 'reason', 'payment_required', 'price', ev.price);
  end if;

  insert into public.event_rsvps(event_id, user_id, status)
    values (p_event_id, auth.uid(), 'going')
    on conflict (event_id, user_id) do update set status = 'going';

  return jsonb_build_object('ok', true, 'price', ev.price);
end;
$$;
revoke execute on function public.rsvp_event(uuid) from public, anon;
grant execute on function public.rsvp_event(uuid) to authenticated;

-- Grant a paid seat (called by the Stripe webhook via service role).
create or replace function public.grant_event_ticket(p_event_id uuid, p_user_id uuid, p_ref text)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.event_rsvps(event_id, user_id, status, paid, payment_ref)
    values (p_event_id, p_user_id, 'going', true, p_ref)
    on conflict (event_id, user_id) do update set status = 'going', paid = true, payment_ref = excluded.payment_ref;
end;
$$;
revoke all on function public.grant_event_ticket(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.grant_event_ticket(uuid, uuid, text) to service_role;
