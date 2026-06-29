DO $$
BEGIN
  PERFORM cron.unschedule('cleanup-web-vitals-daily');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

SELECT cron.schedule(
  'cleanup-web-vitals-daily',
  '15 3 * * *',
  $$ DELETE FROM public.web_vitals WHERE created_at < now() - interval '30 days'; $$
);