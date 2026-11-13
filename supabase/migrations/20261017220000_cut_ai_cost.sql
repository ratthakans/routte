-- Cut AI cost (2026-10-17).
--  1. seed_hot_routes: the 8 most-used combinations (th/en × afternoon/evening
--     × walk/car, 4 stops) instead of 24 — four slots of two, 23:00–23:15 UTC
--     (06:00–06:15 Bangkok). Morning and 6-stop days are made on demand and
--     then cached like any other.
--  2. Sample stories: the run stopped at the call cap after the Anthropic
--     balance ran out mid-run (178 of 300 written). Reset the run so the rest
--     are written — now by Haiku 5.5 — capped at 160 calls.
-- Re-runnable.

create or replace function public.seed_hot_routes(p_slot integer default null)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_secret text;
  v_url text := 'https://hykhcatdsydtdhtgwrrb.supabase.co/functions/v1/generate-route';
  v_key text := 'sb_publishable_BQ8-Q8MtMbZuQjTcwgKsaA_m9augZ5-';
  v_city text := 'Chiang Mai, Thailand';
  v_slot int := coalesce(p_slot, greatest(0, least(3, extract(minute from now())::int / 5)));
  r record;
  n int := 0;
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where trim(name) = 'push_secret' limit 1;
  if v_secret is null or v_secret = '' then
    raise warning 'seed_hot_routes: vault push_secret missing — nothing seeded';
    return 0;
  end if;
  for r in
    with combos as (
      select l.lang, d.daypart, t.transport, s.stops,
             row_number() over (order by s.stops, d.ord, t.transport desc, l.lang desc) - 1 as i
        from (values ('th'), ('en')) l(lang)
       cross join (values ('afternoon', 2), ('evening', 3)) d(daypart, ord)
       cross join (values ('walk'), ('car')) t(transport)
       cross join (values (4)) s(stops)
    )
    select c.* from combos c
     where c.i / 2 = v_slot
       and not exists (
         select 1 from public.route_cache rc
          where rc.cache_key = 'v5:' || lower(v_city) || '::' || c.transport || '::' || c.daypart || '::::::' || c.lang || '::' || c.stops
            and rc.expires_at > now() + interval '36 hours'
       )
  loop
    perform net.http_post(
      url := v_url,
      body := jsonb_build_object(
        'city', v_city,
        'transport', r.transport,
        'daypart', r.daypart,
        'interests', '[]'::jsonb,
        'mood', null,
        'lang', r.lang,
        'stops', r.stops,
        'refresh', true
      ),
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
revoke execute on function public.seed_hot_routes(integer) from public, anon, authenticated;

select cron.schedule('seed-hot-routes', '0-15/5 23 * * *', $cron$ select public.seed_hot_routes(); $cron$);

update public.curate_runs
   set done_at = null, lease_until = null, stats = '{}'::jsonb, updated_at = now()
 where city = 'Chiang Mai:samples';

select cron.schedule('curate-chiang-mai-samples', '* * * * *', $cron$
  select net.http_post(
    url := 'https://hykhcatdsydtdhtgwrrb.supabase.co/functions/v1/curate-city',
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'x-maint-secret',(select decrypted_secret from vault.decrypted_secrets where trim(name) = 'push_secret' limit 1)
    ),
    body := '{"city":"Chiang Mai","mode":"samples","batch":15,"max_calls":160}'::jsonb,
    timeout_milliseconds := 150000
  )
  where not exists (select 1 from public.curate_runs where city = 'Chiang Mai:samples' and done_at is not null)
$cron$);
