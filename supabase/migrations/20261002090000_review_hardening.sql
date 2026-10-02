-- Review hardening (2026-10-02). Each block closes one finding from the full
-- review; the functions patched at the end are the live definitions with only
-- the marked lines added.
begin;

-- 1. Saved cards. profiles was readable by every signed-in member and its
--    owner could write any column — including stripe_customer_id /
--    stripe_default_pm_id, which confirm-charge trusts. Copying someone else's
--    ids into your own profile charged their card. Members now read only their
--    own row, and only the service role (the Stripe edge functions) can set the
--    card fields.
drop policy if exists "Profiles viewable by authenticated" on public.profiles;
drop policy if exists "Users read own profile" on public.profiles;
create policy "Users read own profile" on public.profiles for select to authenticated
  using (auth.uid() = user_id);
drop policy if exists "Admins read profiles" on public.profiles;
create policy "Admins read profiles" on public.profiles for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));

create or replace function public.guard_profile_billing_fields()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.stripe_customer_id := null;
      new.stripe_default_pm_id := null;
      new.stripe_card_last4 := null;
    else
      new.stripe_customer_id := old.stripe_customer_id;
      new.stripe_default_pm_id := old.stripe_default_pm_id;
      new.stripe_card_last4 := old.stripe_card_last4;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists guard_profile_billing_fields on public.profiles;
create trigger guard_profile_billing_fields
  before insert or update on public.profiles
  for each row execute function public.guard_profile_billing_fields();

-- 2. Visit history was readable with the public key alone. Only the engine
--    (service role) and the member themselves read it.
drop policy if exists "public view stop ratings" on public.stop_feedback;

-- 3. Exemplar routes feed the engine's prompt for everyone in a city. Only
--    admins and the service role may mark one or score it.
create or replace function public.guard_saved_route_curation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') in ('authenticated', 'anon')
     and not public.has_role(auth.uid(), 'admin') then
    if tg_op = 'INSERT' then
      new.is_exemplar := false;
      new.quality_score := null;
    else
      new.is_exemplar := old.is_exemplar;
      new.quality_score := old.quality_score;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists guard_saved_route_curation on public.saved_routes;
create trigger guard_saved_route_curation
  before insert or update on public.saved_routes
  for each row execute function public.guard_saved_route_curation();
-- Anything a member marked before this is not curation.
update public.saved_routes set is_exemplar = false
 where is_exemplar and not public.has_role(user_id, 'admin');

-- 4. Venue stories: the publish trigger sets status='approved' before RLS
--    checks the row, and the policy demanded 'pending' — so every venue
--    submission failed. The trigger decides the status; the policy checks who.
drop policy if exists "Venue submits its own story" on public.poi_story_submissions;
create policy "Venue submits its own story" on public.poi_story_submissions for insert to authenticated
  with check (
    submitted_by = auth.uid()
    and exists (select 1 from public.pois p where p.id = poi_id and p.claimed_by = auth.uid())
  );

-- 5. Deals. "Submit for approval" inserts straight as 'pending' — allowed now.
--    An edit can no longer move a deal onto a venue the merchant doesn't own.
drop policy if exists "Merchant inserts own draft deal" on public.deals;
create policy "Merchant inserts own draft deal" on public.deals for insert to authenticated
  with check (
    created_by = auth.uid()
    and status in ('draft', 'pending')
    and exists (select 1 from public.pois p where p.id = poi_id and p.claimed_by = auth.uid())
  );
drop policy if exists "Merchant edits own deal" on public.deals;
create policy "Merchant edits own deal" on public.deals for update to authenticated
  using (
    created_by = auth.uid()
    and exists (select 1 from public.pois p where p.id = poi_id and p.claimed_by = auth.uid())
  )
  with check (
    created_by = auth.uid()
    and status in ('draft', 'pending')
    and exists (select 1 from public.pois p where p.id = poi_id and p.claimed_by = auth.uid())
  );

-- 6. Money owed must outlive the people involved. Deleting a member keeps the
--    charge (member_id → null) so the venue is still paid; a venue with
--    charges or payouts can't be deleted, only deactivated.
alter table public.pos_charges alter column member_id drop not null;
alter table public.pos_charges drop constraint if exists pos_charges_member_id_fkey;
alter table public.pos_charges add constraint pos_charges_member_id_fkey
  foreign key (member_id) references auth.users(id) on delete set null;
alter table public.pos_charges drop constraint if exists pos_charges_poi_id_fkey;
alter table public.pos_charges add constraint pos_charges_poi_id_fkey
  foreign key (poi_id) references public.pois(id) on delete restrict;
alter table public.merchant_payouts drop constraint if exists merchant_payouts_poi_id_fkey;
alter table public.merchant_payouts add constraint merchant_payouts_poi_id_fkey
  foreign key (poi_id) references public.pois(id) on delete restrict;

-- 7. Deleting an account deletes the person's data (PDPA). These columns had
--    no foreign key, so their rows outlived the account. Orphans first.
do $$
declare
  t text;
  cascade_tables text[] := array['picks','poi_interactions','poi_reviews','route_generations',
    'saved_routes','stop_feedback','story_feedback','trip_feedback','user_data_consent',
    'user_subscriptions','user_taste_profile','venue_requests','wishlist'];
begin
  foreach t in array cascade_tables loop
    execute format('delete from public.%I x where x.user_id is not null and not exists (select 1 from auth.users u where u.id = x.user_id)', t);
    execute format('alter table public.%I drop constraint if exists %I', t, t || '_user_id_auth_fkey');
    execute format('alter table public.%I add constraint %I foreign key (user_id) references auth.users(id) on delete cascade', t, t || '_user_id_auth_fkey');
  end loop;
end $$;

delete from public.poi_claims c where not exists (select 1 from auth.users u where u.id = c.requester_id);
alter table public.poi_claims drop constraint if exists poi_claims_requester_auth_fkey;
alter table public.poi_claims add constraint poi_claims_requester_auth_fkey
  foreign key (requester_id) references auth.users(id) on delete cascade;

-- Kept for the record, the person removed.
alter table public.poi_story_submissions alter column submitted_by drop not null;
alter table public.poi_live_updates alter column created_by drop not null;
do $$
declare
  r record;
begin
  for r in select * from (values
      ('analytics_events', 'user_id'), ('deals', 'reviewed_by'), ('poi_claims', 'reviewed_by'),
      ('poi_story_submissions', 'submitted_by'), ('poi_story_submissions', 'reviewed_by'),
      ('poi_live_updates', 'created_by'), ('pois', 'claimed_by')) v(tbl, col)
  loop
    execute format('update public.%I x set %I = null where x.%I is not null and not exists (select 1 from auth.users u where u.id = x.%I)', r.tbl, r.col, r.col, r.col);
    execute format('alter table public.%I drop constraint if exists %I', r.tbl, r.tbl || '_' || r.col || '_auth_fkey');
    execute format('alter table public.%I add constraint %I foreign key (%I) references auth.users(id) on delete set null', r.tbl, r.tbl || '_' || r.col || '_auth_fkey', r.col);
  end loop;
end $$;

-- 8. Venue capacity counted any 'routed' row a client wrote, so throwaway
--    accounts could mark a rival "full". A guest now counts only from an
--    account with a confirmed email that is at least a day old, and only while
--    that person routed 12 places or fewer that day (a real day has ~4–8).
create or replace function public.routte_exposure(p_ids uuid[])
returns table (poi_id uuid, today int, week int, cap int, paused boolean, is_full boolean)
language sql
stable
security definer
set search_path = public
as $$
  with bkk as (
    select (date_trunc('day', now() at time zone 'Asia/Bangkok') at time zone 'Asia/Bangkok') as day_start,
           (now() at time zone 'Asia/Bangkok')::date as today
  ), routed as (
    select i.user_id, i.poi_id, i.created_at,
           (i.created_at at time zone 'Asia/Bangkok')::date as d
      from public.poi_interactions i
      join auth.users u on u.id = i.user_id
     where i.action = 'routed'
       and i.created_at >= now() - interval '7 days'
       and u.email_confirmed_at is not null
       and u.created_at < i.created_at - interval '1 day'
  ), per_day as (
    select user_id, d, count(distinct poi_id) as n from routed group by 1, 2
  ), counts as (
    select substr(r.poi_id, 4)::uuid as poi_id,
           count(distinct r.user_id) filter (where r.created_at >= (select day_start from bkk)) as today,
           count(distinct (r.user_id, r.d)) as week
      from routed r
      join per_day pd on pd.user_id = r.user_id and pd.d = r.d and pd.n <= 12
     where r.poi_id = any (select 'db:' || x::text from unnest(p_ids) x)
     group by 1
  )
  select p.id,
         coalesce(c.today, 0)::int,
         coalesce(c.week, 0)::int,
         p.routte_daily_cap,
         coalesce(p.routte_paused_on = (select today from bkk), false),
         coalesce(p.routte_paused_on = (select today from bkk), false)
           or (p.routte_daily_cap is not null and coalesce(c.today, 0) >= p.routte_daily_cap)
    from public.pois p
    left join counts c on c.poi_id = p.id
   where p.id = any (p_ids);
$$;
revoke all on function public.routte_exposure(uuid[]) from public, anon, authenticated;

-- 9. Free-tier metering, atomically. The engine used to count, generate, then
--    insert — twenty requests at once all saw "under the limit". It now
--    reserves the generation first, under a per-member lock, and deletes the
--    reservation if the generation fails.
create or replace function public.reserve_route_generation(p_user uuid, p_limit int)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_used int;
  v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('routegen:' || p_user::text));
  if p_limit is not null then
    select count(*) into v_used from public.route_generations
     where user_id = p_user
       and created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc';
    if v_used >= p_limit then
      return jsonb_build_object('ok', false, 'used', v_used);
    end if;
  end if;
  insert into public.route_generations (user_id) values (p_user) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;
revoke all on function public.reserve_route_generation(uuid, int) from public, anon, authenticated;

-- 10. Launch registration: no throttle meant a bot could register thousands
--     of other people's addresses (and, once email is on, mail each of them).
--     New registrations are limited per network: 20 per 10 minutes is plenty
--     for a room of guests on one wifi.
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
  v_code  text;
  v_ip    text;
  v_ok    boolean;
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

  begin
    v_ip := btrim(split_part(coalesce(nullif(current_setting('request.headers', true), '')::json->>'x-forwarded-for', ''), ',', 1));
  exception when others then v_ip := null;
  end;
  select allowed into v_ok from public.consume_rate_limit('launch_reg:' || coalesce(nullif(v_ip, ''), 'unknown'), 20, 600);
  if not coalesce(v_ok, true) then
    raise exception 'rate_limited' using errcode = '22023';
  end if;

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
  on conflict (event, lower(email)) do nothing
  returning checkin_code into v_code;

  if v_code is null then  -- lost a race with the same email
    select ticket_no into v_no from public.launch_registrations where event = p_event and lower(email) = v_email;
    return jsonb_build_object('ticket_no', v_no, 'already', true);
  end if;
  return jsonb_build_object('ticket_no', v_no, 'already', false, 'code', v_code, 'status', 'requested');
end;
$$;
revoke all on function public.register_launch(text, text, text, text, text, text, text, text) from public;
grant execute on function public.register_launch(text, text, text, text, text, text, text, text) to anon, authenticated;

-- 11. Policies scoped TO public call has_role(), which anon can't execute, so
--     an anon read errored instead of returning nothing. Signed-in only.
alter policy payouts_sel on public.merchant_payouts to authenticated;
alter policy msa_sel on public.merchant_stripe_accounts to authenticated;
alter policy "admins can view web vitals" on public.web_vitals to authenticated;
alter policy sup_threads_sel on public.support_threads to authenticated;
alter policy sup_threads_upd on public.support_threads to authenticated;
alter policy sup_msgs_sel on public.support_messages to authenticated;
alter policy "Own venue requests readable" on public.venue_requests to authenticated;
alter policy pos_charges_sel on public.pos_charges to authenticated;

-- 12. Signed-in-only functions were still executable by anon (each checks
--     auth.uid()/has_role inside; this is the second lock on the door).
do $$
declare
  f text;
begin
  foreach f in array array[
    'admin_event_counts(integer)', 'admin_funnel(integer)', 'admin_overview(integer)',
    'admin_pending_payouts()', 'admin_popular_pois(integer)', 'admin_routes_daily(integer)',
    'admin_top_cities(integer, integer)', 'admin_user_detail(uuid)', 'admin_vibe_perf()',
    'clear_live_update(uuid)', 'delete_account()', 'get_data_consent()',
    'list_data_access_requests()', 'list_data_api_keys()', 'list_report_snapshots(integer)',
    'list_venue_requests()', 'list_waitlist()', 'merchant_home_stats(uuid, integer)',
    'merchant_poi_analytics(uuid, integer)', 'mint_data_api_key(text, text)',
    'post_live_update(uuid, text, numeric, text)', 'request_venue(text, text, text, text, text, text)',
    'review_poi_story(uuid, boolean, text, text)', 'revoke_data_api_key(uuid)',
    'set_badge_design(uuid, text, text, jsonb)', 'set_data_consent(boolean)',
    'share_route(text, text, jsonb)', 'support_mark_read(uuid)', 'support_reply(uuid, text)',
    'unregister_my_push_tokens()', 'update_data_access_status(uuid, text)',
    'update_my_place(uuid, text, text, text, text, text, text)', 'void_redemption(uuid)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- 13. poi_quality (a materialized view) was readable by anon and listed the
--     sample venues whatever the preview flag said. Only the engine reads it,
--     through get_poi_quality().
revoke select on public.poi_quality from anon, authenticated;

-- 14. Communities were archived; this pointed at a table that moved, so
--     set_badge_design errored for any community badge. Nobody is one now.
create or replace function public.is_community_admin(_community_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$ select false $$;

-- 15. Duplicate indexes (same table, same columns).
drop index if exists public.idx_pois_city_active;
drop index if exists public.idx_saved_routes_user_saved;
drop index if exists public.analytics_events_user_idx;
drop index if exists public.idx_analytics_event_created;
drop index if exists public.idx_poi_interactions_user;

-- 16. launch_registrations.updated_at follows every change.
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
drop trigger if exists launch_registrations_touch on public.launch_registrations;
create trigger launch_registrations_touch before update on public.launch_registrations
  for each row execute function public.touch_updated_at();

-- 17. Live functions, patched in place (only the commented lines are new):
--     verify_redemption: one member at a time (advisory lock) so two counters
--       can't both pass the limits; confirm_redemption: clamp the bill amount;
--       approve_poi_claim: only a pending claim on an unclaimed venue;
--       record_referral: new, confirmed accounts only, and at most 3 rewarded
--       referrals per referrer per 30 days.
CREATE OR REPLACE FUNCTION public.verify_redemption(p_token uuid, p_poi_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_member uuid;
  v_badges uuid[];
  v_deal_id uuid;
  v_limit int;
  v_value jsonb;
  v_won_badge uuid;
  v_count int;
  v_name text;
  v_tier text;
  v_icons text[];
  v_redemption uuid;
  v_allowed boolean;
  v_day_start timestamptz;
  v_month_start timestamptz;
  v_month_count int;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'unauthenticated');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.pois WHERE id = p_poi_id AND claimed_by = auth.uid()) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_your_venue');
  END IF;

  SELECT allowed INTO v_allowed
    FROM public.consume_rate_limit('verify:' || auth.uid()::text, 60, 60);
  IF NOT v_allowed THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'rate_limited');
  END IF;

  UPDATE public.redemption_tokens
     SET used_at = now()
   WHERE id = p_token AND used_at IS NULL AND expires_at > now()
   RETURNING user_id INTO v_member;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'expired_or_used');
  END IF;

  -- One member, one decision at a time: two counters scanning two tokens of
  -- the same member at once must not both pass the daily/monthly limits.
  PERFORM pg_advisory_xact_lock(hashtext('redeem:' || v_member::text));

  UPDATE public.redemptions
     SET status = 'voided'
   WHERE user_id = v_member AND status = 'verified'
     AND created_at < now() - interval '15 minutes';

  v_badges := public.effective_badges(v_member);

  SELECT d.id, d.limit_per_day, COALESCE(ov.value, d.base_value), ov.badge_id
    INTO v_deal_id, v_limit, v_value, v_won_badge
  FROM public.deals d
  LEFT JOIN LATERAL (
    SELECT o.value, o.badge_id
      FROM public.deal_badge_overrides o
     WHERE o.deal_id = d.id AND o.badge_id = ANY(v_badges)
     ORDER BY public.deal_value_rank(o.value) DESC
     LIMIT 1
  ) ov ON true
  WHERE d.poi_id = p_poi_id AND d.status = 'published'
    AND (cardinality(d.required_badges) = 0 OR d.required_badges && v_badges)
  ORDER BY public.deal_value_rank(COALESCE(ov.value, d.base_value)) DESC
  LIMIT 1;

  IF v_deal_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'no_deal_for_badges');
  END IF;

  -- start of the current Asia/Bangkok calendar day, as an absolute instant
  v_day_start := date_trunc('day', now() AT TIME ZONE 'Asia/Bangkok') AT TIME ZONE 'Asia/Bangkok';
  SELECT count(*) INTO v_count
    FROM public.redemptions r
   WHERE r.user_id = v_member AND r.deal_id = v_deal_id
     AND r.status IN ('verified','confirmed','manual_entry')
     AND r.created_at >= v_day_start;
  IF v_count >= v_limit THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'limit_reached');
  END IF;

  -- Free members redeem one perk a calendar month (Bangkok), across all
  -- venues; Pro is unlimited. The plan screen and routte.to have promised
  -- this all along — nothing enforced it.
  IF public.member_tier(v_member) = 'free' THEN
    v_month_start := date_trunc('month', now() AT TIME ZONE 'Asia/Bangkok') AT TIME ZONE 'Asia/Bangkok';
    SELECT count(*) INTO v_month_count
      FROM public.redemptions r
     WHERE r.user_id = v_member
       AND r.status IN ('verified','confirmed','manual_entry')
       AND r.created_at >= v_month_start;
    IF v_month_count >= 1 THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'monthly_limit');
    END IF;
  END IF;

  INSERT INTO public.redemptions(deal_id, user_id, poi_id, badge_id, value_desc, status)
    VALUES (v_deal_id, v_member, p_poi_id, v_won_badge, public.deal_value_desc(v_value), 'verified')
    RETURNING id INTO v_redemption;

  SELECT display_name INTO v_name FROM public.profiles WHERE user_id = v_member;
  v_tier := public.member_tier(v_member);
  SELECT COALESCE(array_agg(b.icon), '{}') INTO v_icons
    FROM public.badges b WHERE b.id = ANY(v_badges);

  RETURN jsonb_build_object(
    'ok', true,
    'redemption_id', v_redemption,
    'member_name', COALESCE(v_name, 'Member'),
    'tier', COALESCE(v_tier, 'free'),
    'value_desc', public.deal_value_desc(v_value),
    'badge_icons', to_jsonb(v_icons)
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.confirm_redemption(p_redemption_id uuid, p_amount numeric DEFAULT NULL::numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_poi uuid; v_status text; v_allowed boolean;
BEGIN
  SELECT allowed INTO v_allowed
    FROM public.consume_rate_limit('confirm:' || COALESCE(auth.uid()::text, 'anon'), 60, 60);
  IF NOT v_allowed THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'rate_limited');
  END IF;

  SELECT poi_id, status INTO v_poi, v_status
    FROM public.redemptions WHERE id = p_redemption_id;
  IF v_poi IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.pois WHERE id = v_poi AND claimed_by = auth.uid()) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_your_venue');
  END IF;

  UPDATE public.redemptions
     SET status = 'confirmed',
         -- same sane range as record_manual_redemption; absurd values are dropped
         amount = CASE WHEN p_amount IS NULL OR p_amount < 0 OR p_amount > 100000 THEN NULL ELSE p_amount END, confirmed_at = now()
   WHERE id = p_redemption_id AND status = 'verified'
     AND created_at > now() - interval '10 minutes';
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false,
      'reason', CASE WHEN v_status = 'confirmed' THEN 'already_confirmed' ELSE 'expired' END);
  END IF;

  RETURN jsonb_build_object('ok', true);
END;
$function$;

CREATE OR REPLACE FUNCTION public.approve_poi_claim(_claim_id uuid, _note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  c public.poi_claims%ROWTYPE;
BEGIN
  IF NOT has_role(auth.uid(), 'admin'::app_role) THEN
    RETURN jsonb_build_object('error','forbidden');
  END IF;

  SELECT * INTO c FROM public.poi_claims WHERE id = _claim_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('error','not_found');
  END IF;
  -- A stale claim must not silently move a venue (and its payouts) to someone else.
  IF c.status <> 'pending' THEN
    RETURN jsonb_build_object('error','not_pending');
  END IF;
  IF EXISTS (SELECT 1 FROM public.pois WHERE id = c.poi_id AND claimed_by IS NOT NULL AND claimed_by <> c.requester_id) THEN
    RETURN jsonb_build_object('error','already_claimed');
  END IF;

  UPDATE public.poi_claims
  SET status = 'approved', admin_note = _note,
      reviewed_by = auth.uid(), reviewed_at = now()
  WHERE id = _claim_id;

  UPDATE public.pois
  SET claimed_by = c.requester_id, verified = true, updated_at = now()
  WHERE id = c.poi_id;

  UPDATE public.poi_claims
  SET status = 'rejected',
      admin_note = COALESCE(admin_note, 'Auto-rejected: another claim approved'),
      reviewed_by = auth.uid(), reviewed_at = now()
  WHERE poi_id = c.poi_id AND status = 'pending' AND id <> _claim_id;

  RETURN jsonb_build_object('ok', true, 'poi_id', c.poi_id, 'requester_id', c.requester_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.record_referral(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare
  v_ref uuid;
  v_inserted int;
  v_new boolean;
  v_recent int;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'reason', 'unauthenticated'); end if;
  if p_code is null or length(trim(p_code)) = 0 then return jsonb_build_object('ok', false, 'reason', 'no_code'); end if;

  select user_id into v_ref from public.referral_codes where code = upper(trim(p_code));
  if v_ref is null or v_ref = auth.uid() then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  -- A code is for someone joining: an account older than 7 days, or one
  -- without a confirmed email, can't redeem one (throwaway sign-ups were an
  -- endless free Pro pass for the referrer).
  select (u.created_at > now() - interval '7 days') and u.email_confirmed_at is not null
    into v_new from auth.users u where u.id = auth.uid();
  if not coalesce(v_new, false) then
    return jsonb_build_object('ok', false, 'reason', 'not_new');
  end if;

  insert into public.referrals(referrer_id, referred_id)
    values (v_ref, auth.uid())
    on conflict (referred_id) do nothing;
  get diagnostics v_inserted = row_count;

  -- Give-get: only on the first successful link (re-submits are no-ops).
  if v_inserted = 1 then
    perform public._grant_referral_pass(auth.uid());
    -- The referrer is rewarded for at most 3 friends in any 30 days.
    select count(*) into v_recent from public.referrals
     where referrer_id = v_ref and created_at > now() - interval '30 days';
    if v_recent <= 3 then
      perform public._grant_referral_pass(v_ref);
    end if;
    -- Tell the referrer their invite landed (best-effort).
    perform net.http_post(
      url := 'https://hykhcatdsydtdhtgwrrb.supabase.co/functions/v1/send-push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', (select decrypted_secret from vault.decrypted_secrets where trim(name) = 'push_secret' limit 1)),
      body := jsonb_build_object('user_id', v_ref, 'title', 'Your invite landed 🎉',
        'body', 'A friend joined with your code — you both get 3 days of Routter perks.')
    );
    return jsonb_build_object('ok', true, 'rewarded', true, 'pass_days', 3);
  end if;

  return jsonb_build_object('ok', true, 'rewarded', false);
end;
$function$;


-- 18. A refund claims its charge first ('refunding'), so the nightly payout
--     can't transfer the same money to the venue meanwhile.
alter table public.pos_charges drop constraint if exists pos_charges_status_check;
alter table public.pos_charges add constraint pos_charges_status_check
  check (status in ('pending', 'charging', 'succeeded', 'failed', 'refunding', 'refunded', 'declined'));


-- 19. Weekly market snapshots were computed with k=1, and the data API served
--     them to buyers as history — cells built from a single member. They are
--     now computed at the platform floor (5) and carry their k, which the API
--     checks against each key's own floor.
create or replace function public.snapshot_market_report(p_days int default 30)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare v_id uuid;
begin
  insert into public.data_report_snapshots (window_days, payload)
  values (greatest(coalesce(p_days, 30), 1),
          public._market_intelligence_compute(p_days, 5) || jsonb_build_object('k', 5))
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.snapshot_market_report(int) from public, anon, authenticated;
grant execute on function public.snapshot_market_report(int) to service_role;

commit;
