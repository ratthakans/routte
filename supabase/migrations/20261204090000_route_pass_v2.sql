-- Route Pass, data contract v2 (docs/direction-v9.md + docs/fix-plan-v9.md §1.1).
-- Money is integer satang everywhere. Pass access is a secret link: only its
-- sha256 is stored. Every admin write that matters lands in admin_actions.
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- helpers
create or replace function public._sha256(p text)
 returns text language sql immutable set search_path = public, extensions as $$
  select encode(digest(coalesce(p, ''), 'sha256'), 'hex')
$$;
revoke all on function public._sha256(text) from public, anon, authenticated;

-- ---------------------------------------------------------------- audit log
create table if not exists public.admin_actions (
  id bigserial primary key,
  actor uuid references auth.users(id) on delete set null,
  action text not null,                 -- e.g. 'order.refund', 'route.status', 'gate.set'
  target_kind text,                     -- 'pass_order', 'pass_route', 'poi', 'partner', ...
  target_id text,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists admin_actions_target_idx on public.admin_actions (target_kind, target_id, created_at desc);
alter table public.admin_actions enable row level security;
drop policy if exists admin_actions_read on public.admin_actions;
create policy admin_actions_read on public.admin_actions for select
  using (public.has_role(auth.uid(), 'admin'::public.app_role));

create or replace function public._admin_log(p_action text, p_kind text, p_id text, p_detail jsonb default '{}'::jsonb)
 returns void language sql security definer set search_path = public as $$
  insert into public.admin_actions (actor, action, target_kind, target_id, detail)
  values (auth.uid(), p_action, p_kind, p_id, coalesce(p_detail, '{}'::jsonb));
$$;
revoke all on function public._admin_log(text, text, text, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------- catalogue
create table if not exists public.pass_routes (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,80}$'),
  city text not null,
  area text not null,
  vibe text not null check (vibe in ('slow_architectural', 'heritage_local', 'craft_zero_proof')),
  kind text not null default 'full' check (kind in ('full', 'half')),
  title_th text not null, title_en text not null,
  blurb_th text, blurb_en text,
  hero_url text,
  price_satang bigint not null check (price_satang > 0),          -- 129000 = ฿1,290
  store_value_satang bigint not null check (store_value_satang >= price_satang),
  valid_days integer not null default 30 check (valid_days between 1 and 365),
  status text not null default 'draft' check (status in ('draft', 'live', 'paused')),
  curator_partner_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.pass_route_stops (
  id uuid primary key default gen_random_uuid(),
  route_id uuid not null references public.pass_routes(id) on delete restrict,
  position smallint not null check (position between 1 and 4),
  poi_id uuid not null references public.pois(id) on delete restrict,
  time_slot time not null,
  title_th text not null, title_en text not null,
  menu_th text not null, menu_en text not null,        -- what the guest is served
  why_th text, why_en text,                            -- "why Routte picked this"
  story_th text, story_en text,
  audio_url text,
  store_value_satang bigint not null check (store_value_satang > 0),
  merchant_budget_satang bigint not null check (merchant_budget_satang > 0),
  unique (route_id, position)
);
create index if not exists pass_route_stops_poi_idx on public.pass_route_stops (poi_id);

-- A route can only go live with the right number of stops and coherent money.
create or replace function public._pass_route_check() returns trigger
 language plpgsql set search_path = public as $$
declare v_n int; v_value bigint; v_budget bigint;
begin
  if new.status = 'live' then
    select count(*), coalesce(sum(store_value_satang), 0), coalesce(sum(merchant_budget_satang), 0)
      into v_n, v_value, v_budget from public.pass_route_stops where route_id = new.id;
    if v_n <> (case new.kind when 'full' then 4 else 3 end) then
      raise exception 'a % route needs % stops (has %)', new.kind, case new.kind when 'full' then 4 else 3 end, v_n;
    end if;
    if v_value <> new.store_value_satang then
      raise exception 'stop values (%) must add up to the route store value (%)', v_value, new.store_value_satang;
    end if;
    if v_budget >= new.price_satang then
      raise exception 'merchant budget (%) must be below the price (%)', v_budget, new.price_satang;
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists pass_route_check on public.pass_routes;
create trigger pass_route_check before insert or update on public.pass_routes
  for each row execute function public._pass_route_check();

-- ---------------------------------------------------------------- partners
create table if not exists public.partners (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('hotel', 'creator', 'ota')),
  name text not null,
  ref_code text not null unique check (ref_code ~ '^[a-z0-9-]{3,40}$'),
  commission_bp integer not null check (commission_bp between 0 and 5000),  -- basis points: 1500 = 15%
  contact_email text,
  is_juristic boolean not null default false,          -- WHT 3% applies to juristic payees
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.pass_routes
  drop constraint if exists pass_routes_curator_fk,
  add constraint pass_routes_curator_fk foreign key (curator_partner_id) references public.partners(id) on delete restrict;

-- Bank details live apart, admin-only.
create table if not exists public.partner_payout_accounts (
  partner_id uuid primary key references public.partners(id) on delete cascade,
  bank text, account_name text, account_no text, tax_id text,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- orders
create table if not exists public.pass_orders (
  id uuid primary key default gen_random_uuid(),
  route_id uuid not null references public.pass_routes(id) on delete restrict,
  buyer_email text not null,
  buyer_name text,
  locale text not null default 'en' check (locale in ('th', 'en')),
  amount_satang bigint not null check (amount_satang > 0),
  partner_id uuid references public.partners(id) on delete restrict,
  ref_code text,
  partner_commission_bp integer not null default 0,     -- snapshot at purchase
  partner_commission_satang bigint not null default 0,
  status text not null default 'pending' check (status in ('pending', 'paid', 'expired', 'refunded', 'cancelled')),
  stripe_session_id text unique,
  stripe_payment_intent_id text,
  access_token_hash text not null unique,
  access_token_enc text,                                -- AES-GCM with PASS_TOKEN_KEY (edge only), to email the link after payment
  paid_at timestamptz,
  valid_from date,                                      -- Asia/Bangkok date of payment
  expires_at timestamptz,
  refunded_satang bigint not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists pass_orders_route_idx on public.pass_orders (route_id, created_at desc);
create index if not exists pass_orders_email_idx on public.pass_orders (lower(buyer_email));

-- One-time redeem codes: 90 seconds, consumed atomically.
create table if not exists public.pass_redeem_codes (
  id bigserial primary key,
  order_id uuid not null references public.pass_orders(id) on delete cascade,
  stop_id uuid not null references public.pass_route_stops(id) on delete restrict,
  code_hash text not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists pass_redeem_codes_lookup on public.pass_redeem_codes (order_id, stop_id, created_at desc);

create table if not exists public.pass_redemptions (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.pass_orders(id) on delete restrict,
  stop_id uuid not null references public.pass_route_stops(id) on delete restrict,
  poi_id uuid not null references public.pois(id) on delete restrict,
  merchant_budget_satang bigint not null,               -- snapshot
  status text not null default 'confirmed' check (status in ('confirmed', 'voided')),
  redeemed_at timestamptz not null default now(),
  voided_at timestamptz,
  unique (order_id, stop_id)
);
create index if not exists pass_redemptions_poi_idx on public.pass_redemptions (poi_id, redeemed_at desc);

create table if not exists public.guestbook_notes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.pass_orders(id) on delete cascade,
  stop_id uuid not null references public.pass_route_stops(id) on delete restrict,
  poi_id uuid not null references public.pois(id) on delete restrict,
  body text not null check (char_length(body) between 1 and 280),
  status text not null default 'visible' check (status in ('visible', 'hidden')),
  created_at timestamptz not null default now(),
  unique (order_id, stop_id)
);

-- ---------------------------------------------------------------- payouts
create table if not exists public.payout_runs (
  id uuid primary key default gen_random_uuid(),
  payee_kind text not null check (payee_kind in ('merchant', 'partner')),
  period_start date not null,
  period_end date not null,
  status text not null default 'draft' check (status in ('draft', 'locked', 'paid')),
  paid_at timestamptz,
  paid_ref text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (payee_kind, period_start, period_end)
);

create table if not exists public.payout_lines (
  id bigserial primary key,
  payout_run_id uuid not null references public.payout_runs(id) on delete restrict,
  payee_kind text not null check (payee_kind in ('merchant', 'partner')),
  payee_id uuid not null,                               -- pois.id or partners.id
  order_id uuid not null references public.pass_orders(id) on delete restrict,
  stop_id uuid references public.pass_route_stops(id) on delete restrict,
  amount_satang bigint not null,
  wht_satang bigint not null default 0,
  vat_satang bigint not null default 0,
  created_at timestamptz not null default now()
);
create unique index if not exists payout_lines_once on public.payout_lines
  (payee_kind, payee_id, order_id, coalesce(stop_id, '00000000-0000-0000-0000-000000000000'::uuid));

-- ---------------------------------------------------------------- RLS
alter table public.pass_routes enable row level security;
alter table public.pass_route_stops enable row level security;
alter table public.partners enable row level security;
alter table public.partner_payout_accounts enable row level security;
alter table public.pass_orders enable row level security;
alter table public.pass_redeem_codes enable row level security;
alter table public.pass_redemptions enable row level security;
alter table public.guestbook_notes enable row level security;
alter table public.payout_runs enable row level security;
alter table public.payout_lines enable row level security;

do $$
declare t text;
begin
  -- Admins read and write everything directly (the builder screens).
  foreach t in array array['pass_routes', 'pass_route_stops', 'partners', 'partner_payout_accounts',
                           'pass_orders', 'pass_redemptions', 'guestbook_notes', 'payout_runs', 'payout_lines'] loop
    execute format('drop policy if exists %I on public.%I', t || '_admin', t);
    execute format('create policy %I on public.%I for all using (public.has_role(auth.uid(), ''admin''::public.app_role)) with check (public.has_role(auth.uid(), ''admin''::public.app_role))', t || '_admin', t);
  end loop;
end $$;

-- Venue owners see redemptions at their venue (realtime filter on poi_id) and their payout lines.
drop policy if exists pass_redemptions_owner on public.pass_redemptions;
create policy pass_redemptions_owner on public.pass_redemptions for select
  using (exists (select 1 from public.pois p where p.id = poi_id and p.claimed_by = auth.uid()));
drop policy if exists payout_lines_owner on public.payout_lines;
create policy payout_lines_owner on public.payout_lines for select
  using (payee_kind = 'merchant' and exists (select 1 from public.pois p where p.id = payee_id and p.claimed_by = auth.uid()));
drop policy if exists pass_route_stops_owner on public.pass_route_stops;
create policy pass_route_stops_owner on public.pass_route_stops for select
  using (exists (select 1 from public.pois p where p.id = poi_id and p.claimed_by = auth.uid()));

do $$ begin
  alter publication supabase_realtime add table public.pass_redemptions;
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------- public: sales page
create or replace function public._pass_route_json(p_route_id uuid)
 returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', r.id, 'slug', r.slug, 'city', r.city, 'area', r.area, 'vibe', r.vibe, 'kind', r.kind,
    'title_th', r.title_th, 'title_en', r.title_en, 'blurb_th', r.blurb_th, 'blurb_en', r.blurb_en,
    'hero_url', r.hero_url, 'price_satang', r.price_satang, 'store_value_satang', r.store_value_satang,
    'valid_days', r.valid_days, 'status', r.status,
    'stops', coalesce((select jsonb_agg(jsonb_build_object(
        'id', s.id, 'position', s.position, 'time_slot', to_char(s.time_slot, 'HH24:MI'),
        'poi_id', s.poi_id, 'venue', p.name, 'lat', p.lat, 'lng', p.lng, 'photo_url', p.photo_url,
        'title_th', s.title_th, 'title_en', s.title_en, 'menu_th', s.menu_th, 'menu_en', s.menu_en,
        'why_th', s.why_th, 'why_en', s.why_en, 'store_value_satang', s.store_value_satang)
        order by s.position)
      from public.pass_route_stops s join public.pois p on p.id = s.poi_id where s.route_id = r.id), '[]'::jsonb))
  from public.pass_routes r where r.id = p_route_id;
$$;
revoke all on function public._pass_route_json(uuid) from public, anon, authenticated;

create or replace function public.pass_route_public(p_slug text)
 returns jsonb language sql stable security definer set search_path = public as $$
  select public._pass_route_json(r.id) from public.pass_routes r where r.slug = p_slug and r.status = 'live';
$$;
grant execute on function public.pass_route_public(text) to anon, authenticated;

-- ---------------------------------------------------------------- wallet (secret link, no account)
create or replace function public._pass_order_by_token(p_token text)
 returns public.pass_orders language sql stable security definer set search_path = public as $$
  select * from public.pass_orders where access_token_hash = public._sha256(p_token) limit 1;
$$;
revoke all on function public._pass_order_by_token(text) from public, anon, authenticated;

create or replace function public.pass_wallet(p_token text)
 returns jsonb language plpgsql stable security definer set search_path = public as $$
declare o public.pass_orders;
begin
  o := public._pass_order_by_token(p_token);
  if o.id is null then return null; end if;
  return jsonb_build_object(
    'order', jsonb_build_object('id', o.id, 'status', o.status, 'buyer_name', o.buyer_name, 'locale', o.locale,
                                'valid_from', o.valid_from, 'expires_at', o.expires_at, 'amount_satang', o.amount_satang),
    'route', public._pass_route_json(o.route_id)
             || jsonb_build_object('status', (select status from public.pass_routes where id = o.route_id)),
    'redeemed', coalesce((select jsonb_agg(jsonb_build_object('stop_id', stop_id, 'redeemed_at', redeemed_at))
                          from public.pass_redemptions where order_id = o.id and status = 'confirmed'), '[]'::jsonb),
    'notes', coalesce((select jsonb_agg(jsonb_build_object('stop_id', stop_id, 'body', body))
                       from public.guestbook_notes where order_id = o.id), '[]'::jsonb)
  );
end $$;
grant execute on function public.pass_wallet(text) to anon, authenticated;

-- Start a redemption: a 6-digit code valid for 90 seconds, shown big to staff.
create or replace function public.pass_redeem_start(p_token text, p_stop_id uuid)
 returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare o public.pass_orders; v_code text; v_exp timestamptz := now() + interval '90 seconds'; v_recent int;
begin
  o := public._pass_order_by_token(p_token);
  if o.id is null then return jsonb_build_object('error', 'not_found'); end if;
  if o.status <> 'paid' then return jsonb_build_object('error', 'not_paid'); end if;
  if o.expires_at is not null and o.expires_at < now() then return jsonb_build_object('error', 'expired'); end if;
  if not exists (select 1 from public.pass_route_stops where id = p_stop_id and route_id = o.route_id) then
    return jsonb_build_object('error', 'wrong_stop');
  end if;
  if exists (select 1 from public.pass_redemptions where order_id = o.id and stop_id = p_stop_id and status = 'confirmed') then
    return jsonb_build_object('error', 'already_redeemed');
  end if;
  select count(*) into v_recent from public.pass_redeem_codes
   where order_id = o.id and stop_id = p_stop_id and created_at > now() - interval '10 minutes';
  if v_recent >= 6 then return jsonb_build_object('error', 'too_many'); end if;
  v_code := lpad((('x' || encode(gen_random_bytes(4), 'hex'))::bit(32)::bigint % 1000000)::text, 6, '0');
  insert into public.pass_redeem_codes (order_id, stop_id, code_hash, expires_at)
    values (o.id, p_stop_id, public._sha256(o.id::text || ':' || v_code), v_exp);
  return jsonb_build_object('code', v_code, 'expires_at', v_exp);
end $$;
grant execute on function public.pass_redeem_start(text, uuid) to anon, authenticated;

-- Confirm in front of staff: consumes the code and records the redemption once.
create or replace function public.pass_redeem_confirm(p_token text, p_stop_id uuid, p_code text)
 returns jsonb language plpgsql security definer set search_path = public as $$
declare o public.pass_orders; v_code_id bigint; s public.pass_route_stops; v_id uuid;
begin
  o := public._pass_order_by_token(p_token);
  if o.id is null or o.status <> 'paid' then return jsonb_build_object('error', 'not_found'); end if;
  update public.pass_redeem_codes set used_at = now()
   where id = (select id from public.pass_redeem_codes
                where order_id = o.id and stop_id = p_stop_id and used_at is null and expires_at > now()
                  and code_hash = public._sha256(o.id::text || ':' || p_code)
                order by created_at desc limit 1 for update skip locked)
   returning id into v_code_id;
  if v_code_id is null then return jsonb_build_object('error', 'code_invalid_or_expired'); end if;
  select * into s from public.pass_route_stops where id = p_stop_id;
  insert into public.pass_redemptions (order_id, stop_id, poi_id, merchant_budget_satang)
    values (o.id, s.id, s.poi_id, s.merchant_budget_satang)
    on conflict (order_id, stop_id) do nothing
    returning id into v_id;
  if v_id is null then return jsonb_build_object('error', 'already_redeemed'); end if;
  return jsonb_build_object('ok', true, 'redemption_id', v_id, 'redeemed_at', now());
end $$;
grant execute on function public.pass_redeem_confirm(text, uuid, text) to anon, authenticated;

create or replace function public.pass_guestbook_add(p_token text, p_stop_id uuid, p_body text)
 returns jsonb language plpgsql security definer set search_path = public as $$
declare o public.pass_orders; v_poi uuid;
begin
  o := public._pass_order_by_token(p_token);
  if o.id is null or o.status <> 'paid' then return jsonb_build_object('error', 'not_found'); end if;
  if not exists (select 1 from public.pass_redemptions where order_id = o.id and stop_id = p_stop_id and status = 'confirmed') then
    return jsonb_build_object('error', 'not_redeemed');
  end if;
  select poi_id into v_poi from public.pass_route_stops where id = p_stop_id;
  insert into public.guestbook_notes (order_id, stop_id, poi_id, body)
    values (o.id, p_stop_id, v_poi, left(btrim(p_body), 280))
    on conflict (order_id, stop_id) do update set body = excluded.body, created_at = now();
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.pass_guestbook_add(text, uuid, text) to anon, authenticated;

-- ---------------------------------------------------------------- merchant
create or replace function public.merchant_pass_today(p_poi_id uuid)
 returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_day date := (now() at time zone 'Asia/Bangkok')::date;
begin
  if not exists (select 1 from public.pois where id = p_poi_id and claimed_by = auth.uid()) then
    raise exception 'not your venue' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'stops', coalesce((select jsonb_agg(jsonb_build_object(
        'stop_id', s.id, 'route_slug', r.slug, 'route_title_th', r.title_th, 'route_title_en', r.title_en,
        'time_slot', to_char(s.time_slot, 'HH24:MI'), 'menu_th', s.menu_th, 'menu_en', s.menu_en,
        'merchant_budget_satang', s.merchant_budget_satang))
      from public.pass_route_stops s join public.pass_routes r on r.id = s.route_id
      where s.poi_id = p_poi_id and r.status = 'live'), '[]'::jsonb),
    'active_passes', (select count(*) from public.pass_orders o
                        join public.pass_route_stops s on s.route_id = o.route_id and s.poi_id = p_poi_id
                       where o.status = 'paid' and (o.expires_at is null or o.expires_at > now())
                         and not exists (select 1 from public.pass_redemptions x where x.order_id = o.id and x.stop_id = s.id)),
    'redeemed_today', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'stop_id', x.stop_id, 'redeemed_at', x.redeemed_at,
                                   'merchant_budget_satang', x.merchant_budget_satang) order by x.redeemed_at desc)
      from public.pass_redemptions x where x.poi_id = p_poi_id and x.status = 'confirmed'
       and (x.redeemed_at at time zone 'Asia/Bangkok')::date = v_day), '[]'::jsonb)
  );
end $$;
grant execute on function public.merchant_pass_today(uuid) to authenticated;

create or replace function public.merchant_pass_history(p_poi_id uuid, p_from date, p_to date)
 returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from public.pois where id = p_poi_id and claimed_by = auth.uid()) then
    raise exception 'not your venue' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'stop_id', x.stop_id, 'status', x.status,
      'redeemed_at', x.redeemed_at, 'merchant_budget_satang', x.merchant_budget_satang) order by x.redeemed_at desc)
    from public.pass_redemptions x
   where x.poi_id = p_poi_id
     and (x.redeemed_at at time zone 'Asia/Bangkok')::date between p_from and p_to), '[]'::jsonb);
end $$;
grant execute on function public.merchant_pass_history(uuid, date, date) to authenticated;

-- ---------------------------------------------------------------- admin
create or replace function public.admin_pass_orders(p_search text default null, p_status text default null,
                                                    p_limit int default 50, p_offset int default 0)
 returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_admin();
  return jsonb_build_object(
    'total', (select count(*) from public.pass_orders o
               where (p_status is null or o.status = p_status)
                 and (p_search is null or o.buyer_email ilike '%' || p_search || '%' or o.id::text = p_search or o.ref_code = p_search)),
    'rows', coalesce((select jsonb_agg(row_to_json(t)) from (
      select o.id, o.buyer_email, o.buyer_name, o.status, o.amount_satang, o.refunded_satang, o.ref_code,
             o.partner_commission_satang, o.paid_at, o.expires_at, o.created_at, r.slug as route_slug,
             (select count(*) from public.pass_redemptions x where x.order_id = o.id and x.status = 'confirmed') as redeemed_stops
        from public.pass_orders o join public.pass_routes r on r.id = o.route_id
       where (p_status is null or o.status = p_status)
         and (p_search is null or o.buyer_email ilike '%' || p_search || '%' or o.id::text = p_search or o.ref_code = p_search)
       order by o.created_at desc limit least(p_limit, 200) offset greatest(p_offset, 0)) t), '[]'::jsonb));
end $$;
grant execute on function public.admin_pass_orders(text, text, int, int) to authenticated;

create or replace function public.admin_set_route_status(p_route_id uuid, p_status text)
 returns void language plpgsql security definer set search_path = public as $$
declare v_old text;
begin
  perform public._require_admin();
  select status into v_old from public.pass_routes where id = p_route_id;
  update public.pass_routes set status = p_status where id = p_route_id;
  perform public._admin_log('route.status', 'pass_route', p_route_id::text, jsonb_build_object('from', v_old, 'to', p_status));
end $$;
grant execute on function public.admin_set_route_status(uuid, text) to authenticated;

-- Breakage: stops paid for but not redeemed, per order, once the pass has expired.
create or replace view public.pass_breakage with (security_invoker = true) as
select o.id as order_id, o.route_id, s.id as stop_id, s.poi_id, s.merchant_budget_satang
  from public.pass_orders o
  join public.pass_route_stops s on s.route_id = o.route_id
 where o.status = 'paid' and o.expires_at < now()
   and not exists (select 1 from public.pass_redemptions x where x.order_id = o.id and x.stop_id = s.id and x.status = 'confirmed');

-- Housekeeping without HTTP: expire unpaid orders and old codes.
create or replace function public.pass_housekeeping()
 returns void language sql security definer set search_path = public as $$
  update public.pass_orders set status = 'expired' where status = 'pending' and created_at < now() - interval '2 hours';
  delete from public.pass_redeem_codes where expires_at < now() - interval '1 day';
$$;
revoke all on function public.pass_housekeeping() from public, anon, authenticated;

-- ---------------------------------------------------------------- payouts (admin)
-- Build a payout run for a period (Asia/Bangkok dates). Merchants are paid
-- their snapshotted budget per confirmed redemption; partners their
-- commission per paid order, less WHT 3% when the partner is juristic.
-- Re-running the same period adds only lines that aren't there yet.
create or replace function public.admin_payout_build(p_payee_kind text, p_start date, p_end date)
 returns jsonb language plpgsql security definer set search_path = public as $$
declare v_run uuid; v_status text;
begin
  perform public._require_admin();
  if p_payee_kind not in ('merchant', 'partner') then raise exception 'payee_kind must be merchant or partner'; end if;
  if p_end < p_start then raise exception 'period end before start'; end if;

  insert into public.payout_runs (payee_kind, period_start, period_end, created_by)
    values (p_payee_kind, p_start, p_end, auth.uid())
    on conflict (payee_kind, period_start, period_end) do nothing;
  select id, status into v_run, v_status from public.payout_runs
   where payee_kind = p_payee_kind and period_start = p_start and period_end = p_end;
  if v_status <> 'draft' then raise exception 'this run is % and can no longer change', v_status; end if;

  if p_payee_kind = 'merchant' then
    insert into public.payout_lines (payout_run_id, payee_kind, payee_id, order_id, stop_id, amount_satang)
    select v_run, 'merchant', x.poi_id, x.order_id, x.stop_id, x.merchant_budget_satang
      from public.pass_redemptions x
     where x.status = 'confirmed'
       and (x.redeemed_at at time zone 'Asia/Bangkok')::date between p_start and p_end
    on conflict do nothing;
  else
    insert into public.payout_lines (payout_run_id, payee_kind, payee_id, order_id, amount_satang, wht_satang)
    select v_run, 'partner', o.partner_id, o.id, o.partner_commission_satang,
           case when p.is_juristic then round(o.partner_commission_satang * 0.03) else 0 end
      from public.pass_orders o join public.partners p on p.id = o.partner_id
     where o.status = 'paid' and o.partner_commission_satang > 0
       and (o.paid_at at time zone 'Asia/Bangkok')::date between p_start and p_end
    on conflict do nothing;
  end if;

  perform public._admin_log('payout.build', 'payout_run', v_run::text,
    jsonb_build_object('payee_kind', p_payee_kind, 'start', p_start, 'end', p_end));
  return jsonb_build_object('run_id', v_run,
    'lines', (select count(*) from public.payout_lines where payout_run_id = v_run),
    'gross_satang', (select coalesce(sum(amount_satang), 0) from public.payout_lines where payout_run_id = v_run),
    'wht_satang', (select coalesce(sum(wht_satang), 0) from public.payout_lines where payout_run_id = v_run));
end $$;
grant execute on function public.admin_payout_build(text, date, date) to authenticated;

-- draft -> locked (no more lines) -> paid (with the bank reference).
create or replace function public.admin_payout_set_status(p_run_id uuid, p_status text, p_paid_ref text default null)
 returns void language plpgsql security definer set search_path = public as $$
declare v_old text;
begin
  perform public._require_admin();
  select status into v_old from public.payout_runs where id = p_run_id for update;
  if v_old is null then raise exception 'no such run'; end if;
  if not ((v_old = 'draft' and p_status = 'locked') or (v_old = 'locked' and p_status in ('draft', 'paid'))) then
    raise exception 'cannot go from % to %', v_old, p_status;
  end if;
  if p_status = 'paid' and nullif(btrim(p_paid_ref), '') is null then raise exception 'a payment reference is required'; end if;
  update public.payout_runs
     set status = p_status,
         paid_at = case when p_status = 'paid' then now() else paid_at end,
         paid_ref = case when p_status = 'paid' then btrim(p_paid_ref) else paid_ref end
   where id = p_run_id;
  perform public._admin_log('payout.status', 'payout_run', p_run_id::text, jsonb_build_object('from', v_old, 'to', p_status, 'ref', p_paid_ref));
end $$;
grant execute on function public.admin_payout_set_status(uuid, text, text) to authenticated;

-- One quiet job, plain SQL (no HTTP): expire unpaid orders, drop old codes.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 'pass-housekeeping') then
      perform cron.unschedule('pass-housekeeping');
    end if;
    perform cron.schedule('pass-housekeeping', '*/15 * * * *', 'select public.pass_housekeeping()');
  end if;
end $$;
