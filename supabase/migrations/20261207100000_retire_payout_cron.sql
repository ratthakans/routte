-- Retire the legacy scan-to-pay payout sweep. NOT APPLIED: waits for the user's go.
-- The payout-merchants function is removed from the repo; its nightly cron must stop calling it.
--
-- Safety: payout-merchants is what moves money still owed to venues for old scan-to-pay charges. If any succeeded
-- charge is still unpaid, this migration refuses to run, so nobody's money is stranded quietly. Settle those first
-- (run payout-merchants one last time, or pay by hand and stamp payout_id), then apply.
do $$
declare v_n bigint; v_sum numeric;
begin
  select count(*), coalesce(sum(net_amount), 0) into v_n, v_sum
    from public.pos_charges where status = 'succeeded' and payout_id is null;
  if v_n > 0 then
    raise exception 'retire_payout_cron: % succeeded scan-to-pay charge(s) are still unpaid (net %). Settle them before unscheduling the payout.', v_n, v_sum;
  end if;
  if exists (select 1 from cron.job where jobname = 'payout-merchants-nightly') then
    perform cron.unschedule('payout-merchants-nightly');
  end if;
end $$;
