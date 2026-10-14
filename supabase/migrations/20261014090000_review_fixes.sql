-- Review fixes (2026-10-14). Re-runnable: create or replace / if exists
-- throughout. Apply as one file inside a transaction (README → "Applying a
-- migration"); never `db push`.
--
--  1. pos_charges: 'disputed' status + needs_review flag (stripe-webhook's
--     charge.refunded / charge.dispute.created; payout-merchants skips flagged rows).
--  2. _request_ip(): the caller's IP as the platform saw it (cf-connecting-ip,
--     x-real-ip, else the RIGHTMOST x-forwarded-for — the left is client-written).
--  3. refresh_hot_route_cache: v5 keys, and it authenticates (x-maint-secret
--     from the vault) — generate-route now refuses anonymous fresh days, so the
--     re-warm had been 401ing every hour.
--  4. Cron: maintenance daily; payout-merchants also sends x-payout-secret.
--  5. merchant_poi_analytics: baht_saved is the member's saving, Bangkok buckets.
--  6. deals: merchants may delete their own draft OR rejected perks.
--  7. share_route: strips private fields server-side, refuses sample cities.
--  8. register_launch / join_waitlist / join_early_access: rate limited first,
--     uniform answers; anon can no longer insert into early_access_signups directly.
--  9. list_waitlist(p_limit, p_offset) with total_count.
-- 10. search_path / execute grants / event-covers writes / FK indexes.

-- ── 1. pos_charges ───────────────────────────────────────────────────────────
alter table public.pos_charges add column if not exists needs_review boolean not null default false;
alter table public.pos_charges drop constraint if exists pos_charges_status_check;
alter table public.pos_charges add constraint pos_charges_status_check
  check (status = any (array['pending','charging','succeeded','failed','refunding','refunded','declined','disputed']));
comment on column public.pos_charges.needs_review is
  'Set by stripe-webhook when money was refunded/disputed after payout, or partially refunded. payout-merchants skips flagged rows; a person settles them.';
create index if not exists idx_pos_charges_needs_review on public.pos_charges (created_at) where needs_review;

-- ── 2. caller IP ────────────────────────────────────────────────────────────
-- Cloudflare (in front of every Supabase project) sets cf-connecting-ip and
-- overwrites any client value, so it can't be chosen by the caller. The LEFT
-- of x-forwarded-for can; using it let one network rotate through as many
-- rate-limit buckets as it liked.
create or replace function public._request_ip()
returns text
language plpgsql
stable
set search_path to 'public'
as $$
declare
  h json;
  v text;
  parts text[];
begin
  begin
    h := nullif(current_setting('request.headers', true), '')::json;
  exception when others then
    return 'unknown';
  end;
  if h is null then return 'unknown'; end if;
  v := btrim(coalesce(h->>'cf-connecting-ip', ''));
  if v <> '' then return v; end if;
  v := btrim(coalesce(h->>'x-real-ip', ''));
  if v <> '' then return v; end if;
  parts := string_to_array(coalesce(h->>'x-forwarded-for', ''), ',');
  if coalesce(array_length(parts, 1), 0) > 0 then
    v := btrim(parts[array_length(parts, 1)]);
    if v <> '' then return v; end if;
  end if;
  return 'unknown';
end;
$$;
revoke execute on function public._request_ip() from public, anon, authenticated;

-- ── 3. refresh_hot_route_cache ───────────────────────────────────────────────
-- generate-route's key is
--   v5:<city>::<transport>::<daypart>::<interests a|b>::<mood>::<lang>::<stops>[::live:<sig>]
-- (the old function matched 'v4:%', which nothing writes any more, and sent
-- no lang/stops). The call proves itself with x-maint-secret = PUSH_SECRET
-- from the vault; generate-route accepts that only for refresh:true, never a
-- sample city, and doesn't meter it. The publishable key stays as the apikey.
create or replace function public.refresh_hot_route_cache()
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  r record;
  parts text[];
  v_interests jsonb;
  v_body jsonb;
  v_secret text;
  n int := 0;
  v_url text := 'https://hykhcatdsydtdhtgwrrb.supabase.co/functions/v1/generate-route';
  v_key text := 'sb_publishable_BQ8-Q8MtMbZuQjTcwgKsaA_m9augZ5-';
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where trim(name) = 'push_secret' limit 1;
  if v_secret is null or v_secret = '' then
    raise warning 'refresh_hot_route_cache: vault push_secret missing — nothing refreshed';
    return 0;
  end if;
  for r in
    select cache_key
    from public.route_cache
    where hit_count >= 1
      and last_hit_at > now() - interval '10 days'
      and expires_at > now()
      and expires_at < now() + interval '3 hours'
      and cache_key like 'v5:%'
      and cache_key not ilike 'v5:demo %'
    order by hit_count desc
    limit 20
  loop
    parts := string_to_array(substr(r.cache_key, 4), '::');
    if coalesce(array_length(parts, 1), 0) < 7 then continue; end if;
    v_interests := case when parts[4] = '' then '[]'::jsonb
                        else to_jsonb(string_to_array(parts[4], '|')) end;
    v_body := jsonb_build_object(
      'city', parts[1],
      'transport', parts[2],
      'daypart', parts[3],
      'interests', v_interests,
      'mood', nullif(parts[5], ''),
      'lang', parts[6],
      'stops', case when parts[7] ~ '^[0-9]+$' then parts[7]::int else 6 end,
      'refresh', true   -- bypass the cache READ so the entry is truly regenerated
    );
    perform net.http_post(
      url := v_url,
      body := v_body,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', v_key,
        'x-maint-secret', v_secret
      ),
      timeout_milliseconds := 90000
    );
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke execute on function public.refresh_hot_route_cache() from public, anon, authenticated;

-- ── 4. cron ─────────────────────────────────────────────────────────────────
-- maintenance: once a day, 03:30 Bangkok. Same vault-held secret pattern as
-- the other internal jobs. cron.schedule replaces a job of the same name.
select cron.schedule('maintenance-daily', '30 20 * * *', $cron$
  select net.http_post(
    url := 'https://hykhcatdsydtdhtgwrrb.supabase.co/functions/v1/maintenance?job=all',
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'x-maint-secret',(select decrypted_secret from vault.decrypted_secrets where trim(name) = 'push_secret' limit 1)
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  )
$cron$);

-- payout-merchants now wants its own secret (PAYOUT_SECRET, header
-- x-payout-secret) and keeps accepting the shared one only while PAYOUT_SECRET
-- is unset. Send both: the vault's payout_secret once it exists, and the old
-- header until then.
select cron.schedule('payout-merchants-nightly', '0 17 * * *', $cron$
  select net.http_post(
    url := 'https://hykhcatdsydtdhtgwrrb.supabase.co/functions/v1/payout-merchants',
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'x-maint-secret',coalesce((select decrypted_secret from vault.decrypted_secrets where trim(name) = 'push_secret' limit 1), ''),
      'x-payout-secret',coalesce((select decrypted_secret from vault.decrypted_secrets where trim(name) = 'payout_secret' limit 1), '')
    ),
    body := '{}'::jsonb
  )
$cron$);

-- ── 5. merchant_poi_analytics ───────────────────────────────────────────────
-- 'baht_saved' summed the BILL (redemptions.amount). It is what members saved:
-- redemption_saved(value_desc, amount), the same rule the push trigger uses
-- (a % perk saves that share of the bill, a "Free …" perk the bill, anything
-- else nothing). Day and hour buckets are Bangkok time, not UTC. Same shape.
create or replace function public.merchant_poi_analytics(p_poi_id uuid, p_days integer default 30)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_owner  uuid;
  v_place  text;
  v_days   int := greatest(coalesce(p_days, 30), 1);
  v_since  timestamptz := now() - (v_days || ' days')::interval;
  v_match  text;
  v_result jsonb;
begin
  select claimed_by, place_id into v_owner, v_place from pois where id = p_poi_id;
  if not found then
    raise exception 'poi_not_found';
  end if;
  if v_owner is distinct from auth.uid() and not public.has_role(auth.uid(), 'admin') then
    raise exception 'not_your_venue';
  end if;

  v_match := case when v_place is not null and v_place <> '' then 'gp:' || v_place else null end;

  select jsonb_build_object(
    'poi_id', p_poi_id,
    'days',   v_days,

    'redemptions', (
      select jsonb_build_object(
        'count',      count(*),
        'baht_saved', coalesce(sum(public.redemption_saved(value_desc, amount)), 0),
        'customers',  count(distinct user_id)
      )
      from redemptions
      where poi_id = p_poi_id and status = 'confirmed' and created_at >= v_since
    ),

    'redemption_daily', (
      select coalesce(jsonb_agg(jsonb_build_object('d', d, 'n', n, 'baht', baht) order by d), '[]'::jsonb)
      from (
        select (created_at at time zone 'Asia/Bangkok')::date d, count(*) n,
               coalesce(sum(public.redemption_saved(value_desc, amount)), 0) baht
        from redemptions
        where poi_id = p_poi_id and status = 'confirmed' and created_at >= v_since
        group by 1
      ) s
    ),

    'funnel', (
      case when v_match is null then jsonb_build_object('matched', false)
      else (
        select jsonb_build_object(
          'matched',  true,
          'appeared', count(*),
          'picked',   count(*) filter (where action = 'picked'),
          'visited',  count(*) filter (where action = 'visited'),
          'skipped',  count(*) filter (where action = 'skipped')
        )
        from poi_interactions
        where poi_id = v_match and created_at >= v_since
      ) end
    ),

    'peak_hours', (
      select coalesce(jsonb_object_agg(h::text, n), '{}'::jsonb)
      from (
        select extract(hour from (created_at at time zone 'Asia/Bangkok'))::int h, count(*) n
        from (
          select created_at from poi_interactions
            where v_match is not null and poi_id = v_match and created_at >= v_since
          union all
          select created_at from redemptions
            where v_match is null and poi_id = p_poi_id and status = 'confirmed' and created_at >= v_since
        ) t
        group by 1
      ) ph
    )
  )
  into v_result;

  return v_result;
end;
$$;

-- ── 6. deals: delete own draft or rejected ──────────────────────────────────
drop policy if exists "Merchant deletes own draft" on public.deals;
drop policy if exists "Merchant deletes own draft or rejected" on public.deals;
create policy "Merchant deletes own draft or rejected" on public.deals
  for delete to authenticated
  using (created_by = auth.uid() and status in ('draft', 'rejected'));

-- ── 7. share_route ──────────────────────────────────────────────────────────
-- The app already sends a trimmed snapshot (lib/shareRoute.ts), but the RPC is
-- public to every member: strip anything private here too, and refuse the
-- sample catalogue ("Demo …" — isSampleLocation in lib/cities.ts), which must
-- never be presented as a real day.
create or replace function public.share_route(p_name text, p_city text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_allowed boolean;
  v_id uuid;
  v_private text[] := array['center', '_timing', 'persona', 'savedId', 'saved_id', 'brief', 'taste', 'lifestyle',
                            'user_id', 'userId', 'created_by', 'createdBy', 'member_id', 'memberId', 'owner_id', '_cached'];
  v_payload jsonb;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'reason', 'unauthenticated');
  end if;
  if p_name is null or length(trim(p_name)) = 0 or p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    return jsonb_build_object('ok', false, 'reason', 'bad_input');
  end if;
  -- A generated route payload is ~10-40KB; anything huge is abuse.
  if pg_column_size(p_payload) > 200000 then
    return jsonb_build_object('ok', false, 'reason', 'too_large');
  end if;
  if coalesce(p_city, '') ~* '^\s*demo\s' or coalesce(p_payload->>'city', '') ~* '^\s*demo\s' then
    return jsonb_build_object('ok', false, 'reason', 'sample');
  end if;

  select allowed into v_allowed
    from public.consume_rate_limit('share_route:' || auth.uid()::text, 20, 3600);
  if not v_allowed then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end if;

  v_payload := p_payload - v_private;
  if jsonb_typeof(v_payload->'stops') = 'array' then
    v_payload := jsonb_set(v_payload, '{stops}', coalesce((
      select jsonb_agg(case when jsonb_typeof(s) = 'object' then s - v_private else s end order by i)
      from jsonb_array_elements(v_payload->'stops') with ordinality as t(s, i)
    ), '[]'::jsonb));
  end if;

  insert into public.shared_routes(created_by, name, city, payload)
    values (auth.uid(), left(trim(p_name), 120), left(coalesce(p_city, ''), 120), v_payload)
    returning id into v_id;

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

-- ── 8. Public sign-ups ──────────────────────────────────────────────────────
-- register_launch: the per-network limit now runs FIRST (it used to run after
-- the "already registered" lookup, so probing addresses was free), and an
-- address that is already registered gets {ok, already:true} with no ticket
-- number. The guest's ticket link goes to their inbox:
-- launch-email { mode: 'resend', email }.
create or replace function public.register_launch(
  p_name text, p_email text, p_phone text default null, p_role text default 'guest',
  p_company text default null, p_lang text default 'th', p_ref text default null, p_event text default 'cm-2026'
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_name  text := btrim(coalesce(p_name, ''));
  v_no    int;
  v_code  text;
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

  select allowed into v_ok from public.consume_rate_limit('launch_reg:' || public._request_ip(), 20, 600);
  if not coalesce(v_ok, true) then
    raise exception 'rate_limited' using errcode = '22023';
  end if;

  if exists (select 1 from public.launch_registrations where event = p_event and lower(email) = v_email) then
    return jsonb_build_object('ok', true, 'already', true);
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
    return jsonb_build_object('ok', true, 'already', true);
  end if;
  return jsonb_build_object('ok', true, 'ticket_no', v_no, 'already', false, 'code', v_code, 'status', 'requested');
end;
$$;

-- join_waitlist: same body, now limited per network (10 / 10 min).
create or replace function public.join_waitlist(p_email text, p_platform text default null, p_ref text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_ok boolean;
begin
  if p_email is null or p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(p_email) > 254 then
    raise exception 'email_invalid';
  end if;
  select allowed into v_ok from public.consume_rate_limit('waitlist:' || public._request_ip(), 10, 600);
  if not coalesce(v_ok, true) then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end if;
  insert into public.waitlist (email, platform, ref)
  values (left(btrim(p_email), 200),
          case when p_platform in ('ios','android','web') then p_platform else null end,
          left(btrim(coalesce(p_ref, '')), 60))
  on conflict (email) do update set platform = coalesce(excluded.platform, waitlist.platform),
                                    ref = coalesce(waitlist.ref, excluded.ref);
  return jsonb_build_object('ok', true);
end;
$$;

-- join_early_access: Routte 100 sign-up (Landing.tsx), replacing the direct
-- anon INSERT. Rate limited per network (10 / 10 min). Same answer whether the
-- address is new or already signed up, so it can't be used to test addresses.
create or replace function public.join_early_access(
  p_email text, p_name text default null, p_city text default null, p_why text default null, p_source text default 'routte.to'
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_email text := btrim(coalesce(p_email, ''));
  v_ok boolean;
begin
  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then
    raise exception 'email_invalid' using errcode = '22023';
  end if;
  select allowed into v_ok from public.consume_rate_limit('early_access:' || public._request_ip(), 10, 600);
  if not coalesce(v_ok, true) then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end if;
  insert into public.early_access_signups (email, name, city, why, source, status)
  values (
    v_email,
    nullif(left(btrim(coalesce(p_name, '')), 120), ''),
    nullif(left(btrim(coalesce(p_city, '')), 80), ''),
    nullif(left(btrim(coalesce(p_why, '')), 500), ''),
    nullif(left(btrim(coalesce(p_source, '')), 40), ''),
    'new'
  )
  on conflict ((lower(email))) do nothing;
  return jsonb_build_object('ok', true);
end;
$$;
grant execute on function public.join_early_access(text, text, text, text, text) to anon, authenticated;

drop policy if exists "Anyone can sign up" on public.early_access_signups;
revoke insert on table public.early_access_signups from anon;

-- ── 9. list_waitlist paging ─────────────────────────────────────────────────
-- Was a hard 1000-row cap. Now pages, and every row carries the full count.
drop function if exists public.list_waitlist();
create or replace function public.list_waitlist(p_limit integer default 1000, p_offset integer default 0)
returns table (id uuid, email text, platform text, ref text, created_at timestamptz, total_count bigint)
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query
    select w.id, w.email, w.platform, w.ref, w.created_at, count(*) over () as total_count
      from public.waitlist w
     order by w.created_at desc, w.id
     limit least(greatest(coalesce(p_limit, 1000), 1), 5000)
    offset greatest(coalesce(p_offset, 0), 0);
end;
$$;
revoke execute on function public.list_waitlist(integer, integer) from public, anon;
grant execute on function public.list_waitlist(integer, integer) to authenticated;

-- ── 10. Hygiene ─────────────────────────────────────────────────────────────
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.protect_granted_pro()', 'public.deal_value_rank(jsonb)', 'public.deal_value_desc(jsonb)',
    'public.redemption_saved(text, numeric)', 'public.touch_updated_at()'
  ] loop
    if to_regprocedure(f) is not null then
      execute format('alter function %s set search_path = public', f);
    end if;
  end loop;

  -- Trigger functions: fired by their triggers, never called directly.
  foreach f in array array[
    'public.notify_redemption_confirmed()', 'public.routte100_on_signup_status()',
    'public.routte100_on_new_user()', 'public.poi_live_updates_fill_city()'
  ] loop
    if to_regprocedure(f) is not null then
      execute format('revoke execute on function %s from public, anon, authenticated', f);
    end if;
  end loop;
end $$;

-- Events are gone (archived 2026-09; nothing in the apps uploads a cover any
-- more). Keep existing covers readable, stop new writes.
drop policy if exists "covers write own" on storage.objects;
drop policy if exists "covers update own" on storage.objects;
drop policy if exists "covers delete own" on storage.objects;

-- Unindexed foreign keys (deletes on the parent scanned these tables).
create index if not exists idx_redemptions_deal_id on public.redemptions (deal_id);
create index if not exists idx_redemption_tokens_user_id on public.redemption_tokens (user_id);
create index if not exists idx_poi_claims_reviewed_by on public.poi_claims (reviewed_by);
create index if not exists idx_deals_reviewed_by on public.deals (reviewed_by);
