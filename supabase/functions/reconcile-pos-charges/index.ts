// Reconcile scan-to-pay charges that confirm-charge left 'pending' because the
// PaymentIntent came back 'processing' (Thai cards needing async settlement).
// Runs on a cron; polls each charge's PaymentIntent on its connected account and
// flips the row to succeeded/failed once Stripe settles it. Deterministic
// backstop to the payment_intent.* Connect webhook.
// verify_jwt=false; authenticated with the shared PUSH_SECRET (x-push-secret).
// Config: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, STRIPE_SECRET_KEY, PUSH_SECRET
import { createClient } from 'npm:@supabase/supabase-js@2';

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  try {
    // Fail closed: this endpoint has verify_jwt=false, so a missing PUSH_SECRET
    // must reject (not silently allow anyone to trigger reconciliation).
    const pushSecret = Deno.env.get('PUSH_SECRET');
    if (!pushSecret || req.headers.get('x-push-secret') !== pushSecret) {
      return json({ error: 'unauthorized' }, 401);
    }
    const secret = Deno.env.get('STRIPE_SECRET_KEY')!;
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    // Processing charges: pending, already have a PaymentIntent, and old enough
    // to have plausibly settled (give async capture a couple of minutes).
    // Filter the age in code (can't coalesce() two columns in a PostgREST filter).
    const { data: pending } = await admin.from('pos_charges')
      .select('id, poi_id, stripe_payment_intent_id, requested_at, created_at')
      .eq('status', 'pending')
      .not('stripe_payment_intent_id', 'is', null)
      .limit(200);
    const due = (pending || []).filter((r) => {
      const ts = new Date(r.requested_at || r.created_at || 0).getTime();
      return ts && ts < Date.now() - 2 * 60 * 1000;
    });
    if (due.length === 0) return json({ ok: true, checked: 0, updated: [] });

    // Resolve the connected account per poi.
    const poiIds = [...new Set(due.map((r) => r.poi_id))];
    const { data: accts } = await admin.from('merchant_stripe_accounts')
      .select('poi_id, stripe_account_id').in('poi_id', poiIds);
    const acctByPoi = new Map((accts || []).map((a) => [a.poi_id, a.stripe_account_id]));

    const updated: unknown[] = [];
    for (const r of due) {
      const acctId = acctByPoi.get(r.poi_id);
      if (!acctId) continue;
      const pr = await fetch(`https://api.stripe.com/v1/payment_intents/${r.stripe_payment_intent_id}`, {
        headers: { Authorization: `Bearer ${secret}`, 'Stripe-Account': acctId },
      }).then(async (x) => ({ ok: x.ok, body: await x.json() }));
      if (!pr.ok) continue;
      const st = pr.body?.status;
      if (st === 'succeeded') {
        await admin.from('pos_charges').update({ status: 'succeeded', failure_reason: null }).eq('id', r.id).eq('status', 'pending');
        updated.push({ id: r.id, to: 'succeeded' });
      } else if (['canceled', 'requires_payment_method'].includes(st)) {
        await admin.from('pos_charges').update({ status: 'failed', commission_amount: 0, net_amount: 0, failure_reason: pr.body?.last_payment_error?.message || st }).eq('id', r.id).eq('status', 'pending');
        updated.push({ id: r.id, to: 'failed', reason: st });
      }
      // else still 'processing'/'requires_action' → leave for the next run.
    }
    return json({ ok: true, checked: due.length, updated });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
