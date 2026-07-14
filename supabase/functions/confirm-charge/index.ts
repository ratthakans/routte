// Step 2 of member-approved payment: the MEMBER taps Confirm (or Decline) on
// their phone. Confirm runs the actual Stripe direct charge against the pending
// row created by request-charge; Decline just marks it declined. Only the row's
// own member can act on it.
// Config: STRIPE_SECRET_KEY, PUSH_SECRET
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  // Hoisted so the catch can release a row we claimed before crashing.
  let claimedId: string | null = null;
  let adminForRecovery: ReturnType<typeof createClient> | null = null;
  try {
    const secret = Deno.env.get('STRIPE_SECRET_KEY');
    if (!secret) return json({ configured: false });
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return json({ error: 'Unauthorized' }, 401);
    const url = Deno.env.get('SUPABASE_URL')!;
    const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: 'Unauthorized' }, 401);

    const { charge_id, action } = await req.json();
    if (!charge_id) return json({ error: 'charge_id required' }, 400);

    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    adminForRecovery = admin;
    const { data: charge } = await admin.from('pos_charges')
      .select('id, poi_id, member_id, amount, commission_pct, commission_amount, net_amount, status, poi_name, requested_at, created_at')
      .eq('id', charge_id).maybeSingle();
    if (!charge) return json({ error: 'not_found' }, 404);
    if (charge.member_id !== user.id) return json({ error: 'not_your_charge' }, 403);
    if (charge.status !== 'pending') return json({ error: 'not_pending', message: `Already ${charge.status}` }, 400);

    // Reject a stale approval — a request the merchant has long since abandoned
    // must not be chargeable when an old sheet is tapped later. Mirror the
    // client's 3-min freshness window with a small margin.
    const requestedMs = new Date(charge.requested_at || charge.created_at || 0).getTime();
    if (requestedMs && Date.now() - requestedMs > 5 * 60 * 1000) {
      await admin.from('pos_charges').update({ status: 'declined', failure_reason: 'expired' }).eq('id', charge.id);
      return json({ error: 'expired', message: 'This charge request expired — ask the venue to scan again.' }, 400);
    }

    // Decline — no money moves. Conditional on still-pending so it can't race a
    // confirm that's already charging.
    if (action === 'decline') {
      const { data: d } = await admin.from('pos_charges').update({ status: 'declined' })
        .eq('id', charge.id).eq('status', 'pending').select('id').maybeSingle();
      if (!d) return json({ error: 'not_pending', message: 'This charge was already handled.' }, 409);
      return json({ ok: true, declined: true });
    }

    // Atomically claim the row (pending → charging) BEFORE touching Stripe. If
    // this affects 0 rows, another device already declined/charged it — bail out
    // so we never charge a card for a request the member already declined, and
    // never leave the row 'declined' while money actually moved. The Stripe call
    // stays Idempotency-Keyed, so a claim + retry can't double-charge.
    const { data: claimed } = await admin.from('pos_charges').update({ status: 'charging' })
      .eq('id', charge.id).eq('status', 'pending').select('id').maybeSingle();
    if (!claimed) return json({ error: 'not_pending', message: 'This charge was already handled.' }, 409);
    claimedId = charge.id;

    const stripe = (path: string, form: URLSearchParams, acctHeader?: string) =>
      fetch(`https://api.stripe.com/v1${path}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secret}`, 'Content-Type': 'application/x-www-form-urlencoded',
          ...(acctHeader ? { 'Stripe-Account': acctHeader } : {}),
        },
        body: form.toString(),
      }).then(async (r) => ({ ok: r.ok, body: await r.json() }));

    const { data: msa } = await admin.from('merchant_stripe_accounts')
      .select('stripe_account_id, charges_enabled').eq('poi_id', charge.poi_id).maybeSingle();
    if (!msa?.charges_enabled) {
      await admin.from('pos_charges').update({ status: 'failed', failure_reason: 'venue_not_ready' }).eq('id', charge.id);
      return json({ error: 'not_ready', message: 'Venue is still completing Stripe onboarding' }, 400);
    }
    const acctId = msa.stripe_account_id;

    const { data: prof } = await admin.from('profiles')
      .select('stripe_customer_id, stripe_default_pm_id, stripe_card_last4').eq('user_id', user.id).maybeSingle();
    if (!prof?.stripe_customer_id || !prof?.stripe_default_pm_id) {
      await admin.from('pos_charges').update({ status: 'failed', failure_reason: 'no_card' }).eq('id', charge.id);
      return json({ error: 'no_card' }, 400);
    }

    // Clone the platform card onto the connected account (cached per member×acct).
    let cloneCustomer: string, clonePm: string;
    const { data: cachedClone } = await admin.from('pos_payment_method_clones')
      .select('cloned_customer_id, cloned_pm_id').eq('member_id', user.id).eq('stripe_account_id', acctId).maybeSingle();
    if (cachedClone) {
      cloneCustomer = cachedClone.cloned_customer_id; clonePm = cachedClone.cloned_pm_id;
    } else {
      const cr = await stripe('/customers', new URLSearchParams({ 'metadata[member_id]': user.id }), acctId);
      if (!cr.ok) return json({ error: cr.body?.error?.message, stage: 'clone_customer' }, 400);
      cloneCustomer = cr.body.id;
      const clf = new URLSearchParams();
      clf.set('customer', prof.stripe_customer_id); clf.set('payment_method', prof.stripe_default_pm_id);
      const clr = await stripe('/payment_methods', clf, acctId);
      if (!clr.ok) return json({ error: clr.body?.error?.message, stage: 'clone_payment_method' }, 400);
      clonePm = clr.body.id;
      const atr = await stripe(`/payment_methods/${clonePm}/attach`, new URLSearchParams({ customer: cloneCustomer }), acctId);
      if (!atr.ok) return json({ error: atr.body?.error?.message, stage: 'attach_cloned_pm' }, 400);
      await admin.from('pos_payment_method_clones').upsert({ member_id: user.id, stripe_account_id: acctId, cloned_customer_id: cloneCustomer, cloned_pm_id: clonePm });
    }

    const amt = Number(charge.amount);
    const commission = Number(charge.commission_amount);
    const pf = new URLSearchParams();
    pf.set('amount', String(Math.round(amt * 100)));
    pf.set('currency', 'thb');
    pf.set('customer', cloneCustomer);
    pf.set('payment_method', clonePm);
    pf.set('off_session', 'true');
    pf.set('confirm', 'true');
    pf.set('application_fee_amount', String(Math.round(commission * 100)));
    pf.set('description', `Routte pay · ${charge.poi_name || 'venue'}`);
    pf.set('metadata[kind]', 'pos_charge');
    pf.set('metadata[charge_id]', charge.id);
    // Idempotency-keyed on the pending row so a double-tap can't double-charge.
    const pr = await fetch('https://api.stripe.com/v1/payment_intents', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`, 'Content-Type': 'application/x-www-form-urlencoded',
        'Stripe-Account': acctId, 'Idempotency-Key': `poscharge_${charge.id}`,
      },
      body: pf.toString(),
    }).then(async (r) => ({ ok: r.ok, body: await r.json() }));
    const piStatus: string = pr.body?.status ?? '';
    const succeeded = pr.ok && piStatus === 'succeeded';

    // 'processing' = funds may still capture asynchronously. Do NOT mark failed
    // (that would tell the member "declined" while the charge later succeeds).
    // Keep the row pending with the PaymentIntent recorded; reconciliation to
    // 'succeeded' should come from a payment_intent.succeeded webhook on the
    // connected account. 'requires_action' cannot complete off-session, so it
    // is a genuine failure and falls through to the failed branch below.
    if (pr.ok && piStatus === 'processing') {
      // Money is now in Stripe's async settlement — release the claim back to
      // 'pending' (PI recorded) so reconcile-pos-charges, which polls pending
      // rows that carry a PaymentIntent, can finalize it. Leaving it 'charging'
      // would strand it forever.
      await admin.from('pos_charges').update({ status: 'pending', stripe_payment_intent_id: pr.body?.id ?? null }).eq('id', charge.id);
      return json({ ok: false, processing: true, message: 'Payment is processing — you\'ll get a confirmation shortly.' }, 202);
    }

    await admin.from('pos_charges').update({
      status: succeeded ? 'succeeded' : 'failed',
      stripe_payment_intent_id: pr.body?.id ?? null,
      commission_amount: succeeded ? commission : 0,
      net_amount: succeeded ? Number(charge.net_amount) : 0,
      failure_reason: succeeded ? null : (pr.body?.error?.message || pr.body?.status || 'declined'),
    }).eq('id', charge.id);

    if (!succeeded) return json({ ok: false, error: 'charge_failed', message: pr.body?.error?.message || 'Card was declined' }, 402);

    return json({ ok: true, amount: amt, card_last4: prof.stripe_card_last4, venue: charge.poi_name });
  } catch (e) {
    // If we claimed the row (charging) but threw before writing a terminal
    // status, release it back to pending so it isn't stuck. A retry re-runs the
    // same Idempotency-Keyed PaymentIntent, so this cannot double-charge.
    if (claimedId && adminForRecovery) {
      try { await adminForRecovery.from('pos_charges').update({ status: 'pending' }).eq('id', claimedId).eq('status', 'charging'); } catch { /* best effort */ }
    }
    return json({ error: (e as Error).message }, 500);
  }
});
