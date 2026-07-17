-- Final-QA fixes (applied 2026-07-18):
-- 1) refresh_hot_route_cache: send refresh:true so generate-route actually
--    regenerates. Without it the re-warm request landed while the entry was
--    STILL valid, hit the cache read, and returned the old payload — the
--    "keep hot keys warm" loop was a structural no-op (hence 0 live v4 rows
--    despite hourly successful cron runs). generate-route now treats
--    body.refresh === true as "skip the cache READ, still upsert at the end".
-- 2) Nightly venue settlement at 24:00 Asia/Bangkok (17:00 UTC), per the
--    product flow "โอนยอดให้ร้านค้าตามยอดที่หักแล้ว 24:00" — calls
--    payout-merchants (Transfer from the ØRIONS platform balance to each
--    venue's connected account) using the same vault-held shared-secret
--    pattern as the reconcile cron. Venues without a connected account are
--    skipped (no_connected_account) and their net keeps accruing.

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
      and last_hit_at > now() - interval '10 days'
      and expires_at > now()
      and expires_at < now() + interval '3 hours'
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
      'mood', v_mood,
      'refresh', true   -- bypass the cache READ so the entry is truly regenerated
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

-- Nightly settlement: 17:00 UTC = 00:00 Asia/Bangkok.
select cron.schedule('payout-merchants-nightly', '0 17 * * *', $cron$
  select net.http_post(
    url := 'https://hykhcatdsydtdhtgwrrb.supabase.co/functions/v1/payout-merchants',
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'x-maint-secret',(select decrypted_secret from vault.decrypted_secrets where trim(name) = 'push_secret' limit 1)
    ),
    body := '{}'::jsonb
  )
$cron$);
