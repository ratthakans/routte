-- fix-plan-v9 0.1: notify_redemption_confirmed (20260705100000_push.sql) sent
-- x-push-secret as a literal committed in git. Production was changed to read
-- the vault's 'push_secret', but no migration recorded it, so any database
-- built from this folder still got the literal. This records it.
--
-- The other committed uses are already replaced by later migrations:
-- record_referral (20261002090000), wave() dropped (20260926140000), and the
-- push-nudge / reconcile cron jobs unscheduled (20261203090000).
--
-- One change from what production runs: with no vault secret the push is
-- skipped with a warning instead of being sent without one.
create or replace function public.notify_redemption_confirmed()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare v_saved numeric; v_venue text; v_body text; v_secret text;
begin
  if new.status = 'confirmed' and (old.status is distinct from 'confirmed') and new.user_id is not null then
    select decrypted_secret into v_secret from vault.decrypted_secrets where trim(name) = 'push_secret' limit 1;
    if v_secret is null or v_secret = '' then
      raise warning 'notify_redemption_confirmed: vault push_secret missing — no push sent';
      return new;
    end if;
    select name into v_venue from public.pois where id = new.poi_id;
    v_saved := public.redemption_saved(new.value_desc, new.amount);
    v_body := case when v_saved > 0
      then 'You saved ฿' || v_saved || ' at ' || coalesce(v_venue, 'a venue') || ' · +1 stamp'
      else 'Redeemed at ' || coalesce(v_venue, 'a venue') || ' · +1 stamp' end;
    perform net.http_post(
      url := 'https://hykhcatdsydtdhtgwrrb.supabase.co/functions/v1/send-push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
      body := jsonb_build_object('user_id', new.user_id, 'title', 'Perk redeemed 🎟️', 'body', v_body)
    );
  end if;
  return new;
end;
$$;

-- Trigger function: fired by trg_notify_redemption, never called directly.
revoke execute on function public.notify_redemption_confirmed() from public, anon, authenticated;
