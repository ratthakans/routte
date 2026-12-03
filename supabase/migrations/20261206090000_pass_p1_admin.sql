-- Route Pass admin P1 (product review 3 Dec 2026). NOT APPLIED: to be reviewed and applied on the user's go.
-- Needs 20261205090000_pass_p0_edges (applied).
--
-- 1. Guestbook moderation by RPC, audited (admins can no longer write guestbook_notes directly)
-- 2. Atomic route save: route + stops in one transaction, sold routes locked on the server too
-- 3. Reports: breakage by route and month, partner sales, late redemptions
--
-- Money is integer satang. Days and months are Bangkok.

-- ================================================================ 1. guestbook moderation
create or replace function public.admin_guestbook_set_status(p_note_id uuid, p_status text, p_reason text default null)
 returns void language plpgsql security definer set search_path = public as $$
declare n public.guestbook_notes;
begin
  perform public._require_admin();
  if p_status not in ('visible', 'hidden') then raise exception 'status must be visible or hidden'; end if;
  if p_status = 'hidden' and length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'reason_required'; end if;
  select * into n from public.guestbook_notes where id = p_note_id for update;
  if n.id is null then raise exception 'not_found'; end if;
  if n.status = p_status then return; end if;
  update public.guestbook_notes set status = p_status where id = n.id;
  perform public._admin_log(case when p_status = 'hidden' then 'guestbook.hide' else 'guestbook.show' end,
    'guestbook_note', n.id::text, jsonb_build_object('reason', btrim(coalesce(p_reason, '')), 'poi_id', n.poi_id));
end $$;
revoke all on function public.admin_guestbook_set_status(uuid, text, text) from public, anon;
grant execute on function public.admin_guestbook_set_status(uuid, text, text) to authenticated;

drop policy if exists guestbook_notes_admin on public.guestbook_notes;
drop policy if exists guestbook_notes_admin_read on public.guestbook_notes;
create policy guestbook_notes_admin_read on public.guestbook_notes for select
  using (public.has_role(auth.uid(), 'admin'::public.app_role));

-- ================================================================ 2. atomic route save
-- UNIQUE (route_id, position) must be deferrable: stops are rewritten one at a time, so a swap, or a new stop
-- at the front, has two rows on one position until the loop ends. (No "if exists": if the constraint is not the
-- one expected, fail loudly instead of leaving the old immediate one in place. Nothing uses it as an ON CONFLICT
-- arbiter, which deferrable constraints cannot be.)
alter table public.pass_route_stops
  drop constraint pass_route_stops_route_id_position_key,
  add constraint pass_route_stops_route_id_position_key unique (route_id, position) deferrable initially immediate;

-- p_route: the pass_routes fields (id absent/empty = new route). p_stops: array in slot order; each keeps its id
-- when it has one (redemptions point at stops). Never changes status (admin_set_route_status does that). Once
-- passes have been sold, kind, price, store value and every stop's venue, slot, time and money are frozen.
create or replace function public.admin_save_route(p_route jsonb, p_stops jsonb)
 returns public.pass_routes language plpgsql security definer set search_path = public as $$
declare v_id uuid := nullif(p_route ->> 'id', '')::uuid; r public.pass_routes; old public.pass_routes; s jsonb; i int := 0; v_sid uuid; v_sold boolean := false;
begin
  perform public._require_admin();
  if jsonb_typeof(p_stops) <> 'array' or jsonb_array_length(p_stops) > 4 then raise exception 'bad_stops'; end if;

  if v_id is not null then
    select * into old from public.pass_routes where id = v_id for update;
    if old.id is null then raise exception 'not_found'; end if;
    v_sold := exists (select 1 from public.pass_orders where route_id = v_id and status in ('paid', 'refunded'));
  end if;

  if v_sold then
    if (p_route ->> 'kind') is distinct from old.kind
       or (p_route ->> 'price_satang')::bigint is distinct from old.price_satang
       or (p_route ->> 'store_value_satang')::bigint is distinct from old.store_value_satang
       or jsonb_array_length(p_stops) <> (select count(*) from public.pass_route_stops where route_id = v_id)
       or exists (
         select 1 from jsonb_array_elements(p_stops) with ordinality as e(v, n)
          where not exists (select 1 from public.pass_route_stops x
                             where x.route_id = v_id and x.id = nullif(e.v ->> 'id', '')::uuid and x.position = e.n
                               and x.poi_id = (e.v ->> 'poi_id')::uuid and x.time_slot = (e.v ->> 'time_slot')::time
                               and x.store_value_satang = (e.v ->> 'store_value_satang')::bigint
                               and x.merchant_budget_satang = (e.v ->> 'merchant_budget_satang')::bigint))
    then raise exception 'route_locked'; end if;
  end if;

  if v_id is null then
    insert into public.pass_routes (slug, city, area, vibe, kind, title_th, title_en, blurb_th, blurb_en, hero_url,
                                    price_satang, store_value_satang, valid_days, curator_partner_id, status)
    values (p_route ->> 'slug', p_route ->> 'city', p_route ->> 'area', p_route ->> 'vibe', coalesce(p_route ->> 'kind', 'full'),
            p_route ->> 'title_th', p_route ->> 'title_en', p_route ->> 'blurb_th', p_route ->> 'blurb_en', p_route ->> 'hero_url',
            (p_route ->> 'price_satang')::bigint, (p_route ->> 'store_value_satang')::bigint,
            coalesce((p_route ->> 'valid_days')::int, 30), nullif(p_route ->> 'curator_partner_id', '')::uuid, 'draft')
    returning * into r;
    v_id := r.id;
  end if;

  -- Stops first (while the route row is unchanged), then the route row, whose trigger re-checks a live route
  -- against the new stops; any failure rolls the whole save back.
  set constraints public.pass_route_stops_route_id_position_key deferred;
  delete from public.pass_route_stops x where x.route_id = v_id
     and x.id not in (select (e ->> 'id')::uuid from jsonb_array_elements(p_stops) e where nullif(e ->> 'id', '') is not null);
  for s in select value from jsonb_array_elements(p_stops) loop
    i := i + 1;
    v_sid := nullif(s ->> 'id', '')::uuid;
    if v_sid is null then
      insert into public.pass_route_stops (route_id, position, poi_id, time_slot, title_th, title_en, menu_th, menu_en,
                                           why_th, why_en, story_th, story_en, audio_url, store_value_satang, merchant_budget_satang)
      values (v_id, i, (s ->> 'poi_id')::uuid, (s ->> 'time_slot')::time, s ->> 'title_th', s ->> 'title_en', s ->> 'menu_th', s ->> 'menu_en',
              s ->> 'why_th', s ->> 'why_en', s ->> 'story_th', s ->> 'story_en', s ->> 'audio_url',
              (s ->> 'store_value_satang')::bigint, (s ->> 'merchant_budget_satang')::bigint);
    else
      update public.pass_route_stops set
        position = i, poi_id = (s ->> 'poi_id')::uuid, time_slot = (s ->> 'time_slot')::time,
        title_th = s ->> 'title_th', title_en = s ->> 'title_en', menu_th = s ->> 'menu_th', menu_en = s ->> 'menu_en',
        why_th = s ->> 'why_th', why_en = s ->> 'why_en', story_th = s ->> 'story_th', story_en = s ->> 'story_en',
        audio_url = s ->> 'audio_url', store_value_satang = (s ->> 'store_value_satang')::bigint,
        merchant_budget_satang = (s ->> 'merchant_budget_satang')::bigint
      where id = v_sid and route_id = v_id;
      if not found then raise exception 'unknown_stop'; end if;
    end if;
  end loop;
  -- Check the positions now, so a real duplicate fails here with a clear error rather than at commit.
  set constraints public.pass_route_stops_route_id_position_key immediate;

  update public.pass_routes set
    slug = p_route ->> 'slug', city = p_route ->> 'city', area = p_route ->> 'area', vibe = p_route ->> 'vibe',
    kind = coalesce(p_route ->> 'kind', 'full'), title_th = p_route ->> 'title_th', title_en = p_route ->> 'title_en',
    blurb_th = p_route ->> 'blurb_th', blurb_en = p_route ->> 'blurb_en', hero_url = p_route ->> 'hero_url',
    price_satang = (p_route ->> 'price_satang')::bigint, store_value_satang = (p_route ->> 'store_value_satang')::bigint,
    valid_days = coalesce((p_route ->> 'valid_days')::int, 30), curator_partner_id = nullif(p_route ->> 'curator_partner_id', '')::uuid
  where id = v_id
  returning * into r;
  return r;
end $$;
revoke all on function public.admin_save_route(jsonb, jsonb) from public, anon;
grant execute on function public.admin_save_route(jsonb, jsonb) to authenticated;

-- ================================================================ 3. reports
-- Stops paid for and never redeemed, once the pass has expired (the pass_breakage view), by route and expiry month.
create or replace function public.admin_breakage_report(p_from date, p_to date)
 returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_admin();
  return coalesce((select jsonb_agg(row_to_json(t) order by t.month desc, t.route_title) from (
    with expired as (
      select o.id, o.route_id, date_trunc('month', o.expires_at at time zone 'Asia/Bangkok')::date as month,
             (select count(*) from public.pass_route_stops s where s.route_id = o.route_id) as stops
        from public.pass_orders o
       where o.status = 'paid' and o.expires_at < now()
         and (o.expires_at at time zone 'Asia/Bangkok')::date between p_from and p_to
    ), lost as (
      select b.order_id, count(*) as stops, sum(b.merchant_budget_satang) as satang from public.pass_breakage b group by b.order_id
    )
    select e.route_id, coalesce(nullif(r.title_en, ''), r.slug) as route_title, e.month,
           count(*)::int as passes, sum(e.stops)::int as stops_paid, coalesce(sum(l.stops), 0)::int as stops_unredeemed,
           coalesce(sum(l.satang), 0)::bigint as unredeemed_satang
      from expired e
      join public.pass_routes r on r.id = e.route_id
      left join lost l on l.order_id = e.id
     group by e.route_id, r.title_en, r.slug, e.month) t), '[]'::jsonb);
end $$;
revoke all on function public.admin_breakage_report(date, date) from public, anon;
grant execute on function public.admin_breakage_report(date, date) to authenticated;

-- Per partner, for orders paid in the period: sales, commission after refunds, clawbacks, what has been paid out
-- (gross, clawback lines included) and what is still payable (negative = they owe it back at the next run).
create or replace function public.admin_partner_sales_report(p_from date, p_to date)
 returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_admin();
  return coalesce((select jsonb_agg(row_to_json(t) order by t.gross_satang desc, t.name) from (
    with sold as (
      select o.* from public.pass_orders o
       where o.partner_id is not null and o.status in ('paid', 'refunded')
         and (o.paid_at at time zone 'Asia/Bangkok')::date between p_from and p_to
    ), paid as (
      select l.payee_id, sum(l.amount_satang) as gross, sum(l.wht_satang) as wht
        from public.payout_lines l join public.payout_runs r on r.id = l.payout_run_id
       where l.payee_kind = 'partner' and r.status = 'paid' and l.order_id in (select id from sold)
       group by l.payee_id
    ), claw as (
      select c.payee_id, sum(c.amount_satang) as amount from public.payout_clawbacks c
       where c.payee_kind = 'partner' and c.order_id in (select id from sold) group by c.payee_id
    )
    select p.id as partner_id, p.name, p.kind, p.commission_bp,
           count(s.id)::int as orders,
           coalesce(sum(s.amount_satang), 0)::bigint as gross_satang,
           coalesce(sum(s.refunded_satang), 0)::bigint as refunded_satang,
           coalesce(sum(s.partner_commission_satang), 0)::bigint as commission_satang,
           coalesce(max(claw.amount), 0)::bigint as clawback_satang,
           coalesce(max(paid.gross), 0)::bigint as paid_satang,
           coalesce(max(paid.wht), 0)::bigint as wht_satang,
           (coalesce(sum(s.partner_commission_satang), 0) - coalesce(max(paid.gross), 0))::bigint as payable_satang
      from public.partners p
      join sold s on s.partner_id = p.id
      left join paid on paid.payee_id = p.id
      left join claw on claw.payee_id = p.id
     group by p.id, p.name, p.kind, p.commission_bp) t), '[]'::jsonb);
end $$;
revoke all on function public.admin_partner_sales_report(date, date) from public, anon;
grant execute on function public.admin_partner_sales_report(date, date) to authenticated;

-- Redemptions that need a human: confirmed after the pass expired, or dated inside a merchant payout period that
-- is already locked/paid without being in it (so nobody has paid the venue yet).
create or replace function public.admin_late_redemptions(p_limit int default 200)
 returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_admin();
  return coalesce((select jsonb_agg(row_to_json(t) order by t.redeemed_at desc) from (
    select x.id, x.order_id, x.stop_id, x.poi_id, po.name as venue, o.buyer_email, x.redeemed_at, o.expires_at,
           x.merchant_budget_satang, x.manual,
           (o.expires_at is not null and x.redeemed_at > o.expires_at) as after_expiry,
           closed.period_start as closed_start, closed.period_end as closed_end
      from public.pass_redemptions x
      join public.pass_orders o on o.id = x.order_id
      left join public.pois po on po.id = x.poi_id
      left join lateral (
        select r.period_start, r.period_end from public.payout_runs r
         where r.payee_kind = 'merchant' and r.status <> 'draft'
           and (x.redeemed_at at time zone 'Asia/Bangkok')::date between r.period_start and r.period_end
           and not exists (select 1 from public.payout_lines l where l.kind = 'earning' and l.payee_kind = 'merchant'
                             and l.order_id = x.order_id and l.stop_id = x.stop_id)
         order by r.period_end desc limit 1) closed on true
     where x.status = 'confirmed'
       and ((o.expires_at is not null and x.redeemed_at > o.expires_at) or closed.period_end is not null)
     order by x.redeemed_at desc limit least(greatest(p_limit, 1), 1000)) t), '[]'::jsonb);
end $$;
revoke all on function public.admin_late_redemptions(int) from public, anon;
grant execute on function public.admin_late_redemptions(int) to authenticated;
