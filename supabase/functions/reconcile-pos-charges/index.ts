// Reconcile scan-to-pay charges that confirm-charge left 'pending' because the
// PaymentIntent came back 'processing' (Thai cards needing async settlement).
// Runs on a cron; polls each charge's PaymentIntent on the ØRIONS PLATFORM
// account (confirm-charge bills straight to the platform — no connected
// account) and flips the row to succeeded/failed once Stripe settles it.
// Deterministic backstop to the payment_intent.* webhook.
// verify_jwt=false; authenticated with the shared PUSH_SECRET (x-push-secret).
// Config: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, STRIPE_SECRET_KEY, PUSH_SECRET
import { createClient } from 'npm:@supabase/supabase-js@2';
import { hasSecret } from '../_shared/auth.ts';

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  try {
    // Fail closed: this endpoint has verify_jwt=false, so a missing PUSH_SECRET
    // must reject (not silently allow anyone to trigger reconciliation).
    if (!hasSecret(req, 'x-push-secret', 'PUSH_SECRET')) {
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
    // deno-lint-ignore no-explicit-any
    const due: any[] = (pending || []).filter((r: any) => {
      const ts = new Date(r.requested_at || r.created_at || 0).getTime();
      const wait = r.status === 'charging' ? 10 : 2;
      return ts && ts < Date.now() - wait * 60 * 1000;
    });
    const updated: unknown[] = [];

    // 'charging' with NO PaymentIntent recorded: confirm-charge called Stripe
    // and never learned the answer (timeout, 409 while the idempotent request
    // was still in flight, 5xx). Ask Stripe whether a PaymentIntent exists for
    // the row (confirm-charge stamps metadata charge_id). Search is eventually
    // consistent (~1 min), so only rows older than 10 min are looked up, and
    // only after 30 min with nothing found is the row written off — by then
    // nothing was charged.
    const { data: orphans } = await admin.from('pos_charges')
      .select('id, requested_at, created_at')
      .eq('status', 'charging').is('stripe_payment_intent_id', null)
      .limit(50);
    for (const r of (orphans || []) as any[]) {
      const ts = new Date(r.requested_at || r.created_at || 0).getTime();
      if (!ts || ts > Date.now() - 10 * 60 * 1000) continue;
      const query = `metadata['charge_id']:'${String(r.id).replace(/[^0-9a-f-]/gi, '')}'`;
      const sr = await fetch(`https://api.stripe.com/v1/payment_intents/search?query=${encodeURIComponent(query)}&limit=5`, {
        headers: { Authorization: `Bearer ${secret}` },
      }).then(async (x) => ({ ok: x.ok, body: await x.json().catch(() => ({})) })).catch(() => ({ ok: false, body: {} as any }));
      if (!sr.ok) continue;
      const pis = (sr.body?.data || []) as any[];
      const pi = pis.find((p) => p.status === 'succeeded') ?? pis[0];
      if (!pi) {
        if (ts < Date.now() - 30 * 60 * 1000) {
          await admin.from('pos_charges').update({ status: 'failed', commission_amount: 0, net_amount: 0, failure_reason: 'no_payment_intent' })
            .eq('id', r.id).eq('status', 'charging').is('stripe_payment_intent_id', null);
          updated.push({ id: r.id, to: 'failed', reason: 'no_payment_intent' });
        }
        continue;
      }
      // Record the PaymentIntent; its status is settled by the loop below on
      // this run (succeeded / failed) or a later one (still processing).
      await admin.from('pos_charges').update({ stripe_payment_intent_id: pi.id })
        .eq('id', r.id).eq('status', 'charging').is('stripe_payment_intent_id', null);
      due.push({ id: r.id, status: 'charging', stripe_payment_intent_id: pi.id });
    }

    if (due.length === 0) return json({ ok: true, checked: 0, updated });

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
      } else if (['canceled', 'requires_payment_method', 'requires_action'].includes(st)) {
        // Off-session can't complete 3DS, so requires_action is final too.
        await admin.from('pos_charges').update({ status: 'failed', commission_amount: 0, net_amount: 0, failure_reason: pr.body?.last_payment_error?.code || st }).eq('id', r.id).in('status', ['pending', 'charging']);
        updated.push({ id: r.id, to: 'failed', reason: st });
      }
      // else still 'processing'/'requires_action' → leave for the next run.
    }
    return json({ ok: true, checked: due.length, updated });
  } catch (e) {
    console.error('reconcile-pos-charges failed', String((e as Error)?.message ?? e).slice(0, 300));
    return json({ error: 'server_error' }, 500);
  }
});
