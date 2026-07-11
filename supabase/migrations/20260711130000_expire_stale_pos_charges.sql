-- Expire scan-to-pay charges left pending past the approval window, so a stale
-- request can never sit around chargeable. Complements confirm-charge's 5-min
-- staleness guard and the Passport 3-min load filter. 'declined' + reason
-- 'expired' (the CHECK constraint has no 'expired' status; 'declined' is the
-- correct "member never approved it" terminal state).

do $$ begin
  perform cron.unschedule('expire-stale-pos-charges');
exception when others then null; end $$;

-- Only expire requests that were NEVER charged (no PaymentIntent) — an
-- abandoned approval. A pending row WITH a stripe_payment_intent_id is a
-- 'processing' charge awaiting async settlement; reconcile-pos-charges resolves
-- those against Stripe, so expiry must not blindly decline them (that would
-- under-record a charge whose money later captures).
select cron.schedule(
  'expire-stale-pos-charges',
  '*/5 * * * *',
  $$update public.pos_charges
       set status = 'declined', failure_reason = 'expired'
     where status = 'pending'
       and stripe_payment_intent_id is null
       and coalesce(requested_at, created_at) < now() - interval '10 minutes'$$
);

-- Reconcile 'processing' charges (pending WITH a PaymentIntent) against Stripe:
-- reconcile-pos-charges polls each PI on its connected account and flips the row
-- to succeeded/failed. Deterministic backstop to the Connect payment_intent.*
-- webhook, so a card that captures asynchronously is never lost.
do $$ begin
  perform cron.unschedule('reconcile-pos-charges');
exception when others then null; end $$;

select cron.schedule(
  'reconcile-pos-charges',
  '*/5 * * * *',
  $$select net.http_post(
      url := 'https://hykhcatdsydtdhtgwrrb.supabase.co/functions/v1/reconcile-pos-charges',
      headers := jsonb_build_object('Content-Type','application/json','x-push-secret','rp_a7Fq2Lx9Zk3Nd8Ub'),
      body := '{}'::jsonb
    )$$
);
