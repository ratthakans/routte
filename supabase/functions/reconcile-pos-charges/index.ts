// Reconcile scan-to-pay charges that confirm-charge left 'pending' because the
// PaymentIntent came back 'processing' (Thai cards needing async settlement).
// Runs on a cron; polls each charge's PaymentIntent on the ØRIONS PLATFORM
// account (confirm-charge bills straight to the platform — no connected
// account) and flips the row to succeeded/failed once Stripe settles it.
// Deterministic backstop to the payment_intent.* webhook.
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
      .select('id, poi_id, status, stripe_payment_intent_id, requested_at, created_at')
      // 'charging' too: confirm-charge can die after Stripe answered and
      // before it wrote the outcome. Give those longer, so a live confirm is
      // never raced.
      .in('status', ['pending', 'charging'])
      .not('stripe_payment_intent_id', 'is', null)
      .limit(200);
    const due = (pending || []).filter((r: any) => {
      const ts = new Date(r.requested_at || r.created_at || 0).getTime();
      const wait = r.status === 'charging' ? 10 : 2;
      return ts && ts < Date.now() - wait * 60 * 1000;
    });
    if (due.length === 0) return json({ ok: true, checked: 0, updated: [] });

    const updated: unknown[] = [];
    for (const r of due) {
      // Platform charge → poll the PI on the platform account (no Stripe-Account
      // header). Works for every venue, onboarded to Connect or not.
      const pr = await fetch(`https://api.stripe.com/v1/payment_intents/${r.stripe_payment_intent_id}`, {
        headers: { Authorization: `Bearer ${secret}` },
      }).then(async (x) => ({ ok: x.ok, body: await x.json() }));
      if (!pr.ok) continue;
      const st = pr.body?.status;
      if (st === 'succeeded') {
        await admin.from('pos_charges').update({ status: 'succeeded', failure_reason: null }).eq('id', r.id).in('status', ['pending', 'charging']);
        updated.push({ id: r.id, to: 'succeeded' });
      } else if (['canceled', 'requires_payment_method'].includes(st)) {
        await admin.from('pos_charges').update({ status: 'failed', commission_amount: 0, net_amount: 0, failure_reason: pr.body?.last_payment_error?.message || st }).eq('id', r.id).in('status', ['pending', 'charging']);
        updated.push({ id: r.id, to: 'failed', reason: st });
      }
      // else still 'processing'/'requires_action' → leave for the next run.
    }
    return json({ ok: true, checked: due.length, updated });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
