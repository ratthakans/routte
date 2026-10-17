-- seed_hot_routes: two requests per slot instead of four.
--
-- Four generate-route calls fired in the same instant left two of them with
-- 503 BOOT_ERROR (the platform could not start that many workers at once);
-- the same two succeeded when sent again on their own. Twelve slots of two,
-- every five minutes from 23:00 UTC (06:00–06:55 Bangkok), seed the same 24
-- combinations. Re-runnable.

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
  v_slot int := coalesce(p_slot, greatest(0, least(11, extract(minute from now())::int / 5)));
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
       cross join (values ('morning', 1), ('afternoon', 2), ('evening', 3)) d(daypart, ord)
       cross join (values ('walk'), ('car')) t(transport)
       cross join (values (4), (6)) s(stops)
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

select cron.schedule('seed-hot-routes', '*/5 23 * * *', $cron$ select public.seed_hot_routes(); $cron$);

-- Seeded Thai days were written by the previous (Haiku) prose; drop them so
-- the next run rewrites them with the Thai prose model.
delete from public.route_cache where cache_key like 'v5:chiang mai, thailand::%::th::%';
