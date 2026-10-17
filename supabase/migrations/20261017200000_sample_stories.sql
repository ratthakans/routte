-- Sample local stories for the Chiang Mai 300 (2026-10-17). Re-runnable:
-- create or replace / cron.schedule (replaces a job of the same name). Apply
-- as one file inside a transaction (README → "Applying a migration"); never
-- `db push`. Deploy curate-city FIRST (it knows mode 'samples' and calls
-- curate_set_sample) — scripts/sample-stories-deploy.sh does it in that order.
--
-- A sample shows what a finished place will look like. It is NOT a local's
-- words: it lives only in pois.source_data.sample_story (never story /
-- host_name / host_role / insider_tip / order_this / best_moment / since_year),
-- the app shows it under "ตัวอย่างเรื่องเล่า · ยังไม่ได้มาจากร้านนี้" /
-- "Sample story · not from this place yet", and heard_stats(), the engine's
-- hasLocalKnowledge / ranking and the writing model never read source_data.
--
--  1. curate_set_sample(poi, key, value): atomic jsonb merge of
--     source_data.sample_story (or .sample_skip when two answers broke the
--     rules). Writes only while the place has no sample yet AND no local story
--     in any real column — a curator's words always win.
--  2. Cron curate-chiang-mai-samples (every minute, temporary): curate-city
--     mode 'samples', ~15 places a call, ≤ 320 Claude (Sonnet 5.5) calls over
--     the whole run. Unschedules itself (curate_finish_job) when a run finds
--     nothing left to write or the call cap is reached. Run key
--     'Chiang Mai:samples' in curate_runs.

-- ── 1. curate_set_sample ────────────────────────────────────────────────────
create or replace function public.curate_set_sample(p_poi uuid, p_key text, p_value jsonb)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  n int;
begin
  if p_key not in ('sample_story', 'sample_skip') then
    raise exception 'curate_set_sample: key must be sample_story or sample_skip';
  end if;
  update public.pois p
     set source_data = coalesce(p.source_data, '{}'::jsonb) || jsonb_build_object(p_key, p_value)
   where p.id = p_poi
     and not (coalesce(p.source_data, '{}'::jsonb) ? 'sample_story')
     and nullif(btrim(coalesce(p.story, '')), '') is null
     and nullif(btrim(coalesce(p.host_name, '')), '') is null
     and nullif(btrim(coalesce(p.insider_tip, '')), '') is null
     and nullif(btrim(coalesce(p.order_this, '')), '') is null
     and nullif(btrim(coalesce(p.best_moment, '')), '') is null;
  get diagnostics n = row_count;
  return n > 0;
end;
$$;
comment on function public.curate_set_sample(uuid, text, jsonb) is
  'curate-city mode samples: merge source_data.sample_story (or sample_skip) only where the place has no sample and no local story. Samples are labelled in the app and never counted as local knowledge.';
revoke execute on function public.curate_set_sample(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.curate_set_sample(uuid, text, jsonb) to service_role;

-- ── 2. cron: curate-chiang-mai-samples (temporary) ──────────────────────────
-- Every minute; a run holds the lease ~150s, so overlapping calls answer
-- {busy:true} and cost nothing. Removes itself (curate_finish_job) when done;
-- the WHERE keeps it silent should the unschedule ever fail.
select cron.schedule('curate-chiang-mai-samples', '* * * * *', $cron$
  select net.http_post(
    url := 'https://hykhcatdsydtdhtgwrrb.supabase.co/functions/v1/curate-city',
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'x-maint-secret',(select decrypted_secret from vault.decrypted_secrets where trim(name) = 'push_secret' limit 1)
    ),
    body := '{"city":"Chiang Mai","mode":"samples","batch":15,"max_calls":320}'::jsonb,
    timeout_milliseconds := 150000
  )
  where not exists (select 1 from public.curate_runs where city = 'Chiang Mai:samples' and done_at is not null)
$cron$);
