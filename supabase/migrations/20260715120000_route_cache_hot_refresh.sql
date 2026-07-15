-- Keep proven-popular route_cache entries warm so real hot paths stay instant.
-- The cache TTL stays short (12h) to keep openNow/hours fresh; instead of blindly
-- pre-generating a fixed city matrix (users pick a long tail of towns — Nan,
-- Phrae, Lamphun… — so a fixed list both misses them and wastes gens), we
-- re-generate ONLY keys that have actually been hit, just before they expire.
-- This auto-targets whatever cities real traffic wants, at minimal cost.

-- 1) Track last hit so we stop re-warming keys nobody has used in a while.
alter table public.route_cache add column if not exists last_hit_at timestamptz not null default now();

create or replace function public.increment_route_cache_hit(_cache_key text)
returns void
language sql
security definer
set search_path to 'public'
as $function$
  update public.route_cache
  set hit_count = hit_count + 1, last_hit_at = now()
  where cache_key = _cache_key;
$function$;

-- 2) Re-warm hot, still-valid keys that are about to expire. Parses the coarse
--    v4 key (v4:city::transport::daypart::interests::mood) back into a request
--    body and fires an async POST at generate-route, which regenerates and
--    upserts the SAME key with a fresh payload + TTL. pg_net makes the HTTP call
--    in the background, so this function returns immediately.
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
  v_mood text;
  v_body jsonb;
  n int := 0;
  v_url text := 'https://hykhcatdsydtdhtgwrrb.supabase.co/functions/v1/generate-route';
  v_key text := 'sb_publishable_BQ8-Q8MtMbZuQjTcwgKsaA_m9augZ5-';
begin
  for r in
    select cache_key
    from public.route_cache
    where hit_count >= 1
      and last_hit_at > now() - interval '10 days'   -- skip keys gone quiet
      and expires_at > now()                          -- still valid…
      and expires_at < now() + interval '3 hours'     -- …but about to lapse
      and cache_key like 'v4:%'
    order by hit_count desc
    limit 20
  loop
    parts := string_to_array(regexp_replace(r.cache_key, '^v[0-9]+:', ''), '::');
    if coalesce(array_length(parts, 1), 0) < 5 then continue; end if;
    v_interests := case when parts[4] = '' then '[]'::jsonb
                        else to_jsonb(string_to_array(parts[4], '|')) end;
    v_mood := nullif(parts[5], '');
    v_body := jsonb_build_object(
      'city', parts[1],
      'transport', parts[2],
      'daypart', parts[3],
      'interests', v_interests,
      'mood', v_mood
    );
    perform net.http_post(
      url := v_url,
      body := v_body,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', v_key,
        'Authorization', 'Bearer ' || v_key
      ),
      timeout_milliseconds := 90000
    );
    n := n + 1;
  end loop;
  return n;
end;
$$;

revoke all on function public.refresh_hot_route_cache() from public, anon, authenticated;

-- 3) Run hourly. Each hot key is re-warmed once per ~12h cycle (as it enters the
--    <3h-to-expiry window), so it never goes cold and stays as fresh as today.
--    Disable with: select cron.unschedule('refresh-hot-routes');
select cron.schedule('refresh-hot-routes', '7 * * * *', $cron$select public.refresh_hot_route_cache();$cron$);
