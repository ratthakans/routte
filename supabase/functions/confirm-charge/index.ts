// Step 2 of member-approved payment: the MEMBER taps Confirm (or Decline) on
// their phone. Confirm runs the actual Stripe direct charge against the pending
// row created by request-charge; Decline just marks it declined. Only the row's
// own member can act on it.
// Config: STRIPE_SECRET_KEY, PUSH_SECRET
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

const PROCESSING = { ok: false, processing: true, message: 'Payment is processing — you\'ll get a confirmation shortly.' };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  // Hoisted so the catch can release a row we claimed before crashing.
  let claimedId: string | null = null;
  // deno-lint-ignore no-explicit-any
  let adminForRecovery: any = null;
  let stripeCalled = false;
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
      // Never expire a charge that already reached Stripe ('processing' keeps
      // the row pending with its PaymentIntent) — the money may still capture,
      // and reconcile / the webhook settle it.
      const { data: exp } = await admin.from('pos_charges').update({ status: 'declined', failure_reason: 'expired' })
        .eq('id', charge.id).eq('status', 'pending').is('stripe_payment_intent_id', null).select('id').maybeSingle();
      if (!exp) return json(PROCESSING, 202);
      return json({ error: 'expired', message: 'This charge request expired — ask the venue to scan again.' }, 400);
    }

    // Decline — no money moves. Conditional on still-pending so it can't race a
    // confirm that's already charging.
    if (action === 'decline') {
      const { data: d } = await admin.from('pos_charges').update({ status: 'declined' })
        .eq('id', charge.id).eq('status', 'pending').is('stripe_payment_intent_id', null).select('id').maybeSingle();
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

    const { data: prof } = await admin.from('profiles')
      .select('stripe_customer_id, stripe_default_pm_id, stripe_card_last4').eq('user_id', user.id).maybeSingle();
    if (!prof?.stripe_customer_id || !prof?.stripe_default_pm_id) {
      await admin.from('pos_charges').update({ status: 'failed', failure_reason: 'no_card' }).eq('id', charge.id);
      return json({ error: 'no_card' }, 400);
    }

    // Charge the member's saved card straight to the ØRIONS platform balance —
    // no connected account, no card cloning, no application_fee. The FULL amount
    // lands in ØRIONS; pos_charges.net_amount is what the venue is owed and gets
    // settled later by payout-merchants (a Transfer on ØRIONS's cycle). This lets
    // a venue accept scan-to-pay before it has finished Stripe Connect onboarding.
    const amt = Number(charge.amount);
    const pf = new URLSearchParams();
    pf.set('amount', String(Math.round(amt * 100)));
    pf.set('currency', 'thb');
    pf.set('customer', prof.stripe_customer_id);
    pf.set('payment_method', prof.stripe_default_pm_id);
    pf.set('off_session', 'true');
    pf.set('confirm', 'true');
    pf.set('description', `Routte pay · ${charge.poi_name || 'venue'}`);
    pf.set('metadata[kind]', 'pos_charge');
    pf.set('metadata[charge_id]', charge.id);
    pf.set('metadata[poi_id]', charge.poi_id);
    // Idempotency-keyed on the pending row so a double-tap can't double-charge.
    // From here on the card may have been charged: a crash or an unclear answer
    // must leave the row 'charging' for reconcile-pos-charges (which finds the
    // PaymentIntent by metadata charge_id), never put it back to 'pending'
    // where the stale-charge cron could expire money that actually moved.
    stripeCalled = true;
    let pr: { status: number; ok: boolean; body: any };
    try {
      pr = await fetch('https://api.stripe.com/v1/payment_intents', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secret}`, 'Content-Type': 'application/x-www-form-urlencoded',
          'Idempotency-Key': `poscharge_${charge.id}`,
        },
        body: pf.toString(),
        signal: AbortSignal.timeout(25000),
      }).then(async (r) => ({ status: r.status, ok: r.ok, body: await r.json().catch(() => ({})) }));
    } catch (e) {
      console.error('confirm-charge: stripe call outcome unknown', charge.id, String(e).slice(0, 200));
      return json(PROCESSING, 202);
    }
    // Stripe's PaymentIntent, whether it came back as the result or inside a
    // card error (402 carries `error.payment_intent`).
    const pi = pr.ok ? pr.body : (pr.body?.error?.payment_intent ?? null);
    const piStatus: string = pi?.status ?? '';
    const succeeded = pr.ok && piStatus === 'succeeded';

    // 'processing' = funds may still capture asynchronously. Do NOT mark failed
    // (that would tell the member "declined" while the charge later succeeds).
    // Release the claim back to 'pending' with the PaymentIntent recorded so
    // reconcile-pos-charges / the payment_intent.* webhook finalize it.
    if (pr.ok && piStatus === 'processing') {
      await admin.from('pos_charges').update({ status: 'pending', stripe_payment_intent_id: pi?.id ?? null }).eq('id', charge.id);
      return json(PROCESSING, 202);
    }

    if (succeeded) {
      await admin.from('pos_charges').update({
        status: 'succeeded',
        stripe_payment_intent_id: pi?.id ?? null,
        // Read straight off the claimed row. A bare `commission` used to live
        // here; its declaration was removed with application_fee_amount in the
        // platform-balance pivot, so this line threw a ReferenceError *after*
        // the card had already been charged — every live charge was taken and
        // then disowned.
        commission_amount: Number(charge.commission_amount),
        net_amount: Number(charge.net_amount),
        failure_reason: null,
      }).eq('id', charge.id);
      return json({ ok: true, amount: amt, card_last4: prof.stripe_card_last4, venue: charge.poi_name });
    }

    // Only a DEFINITE "no" is a failure:
    //   · a PaymentIntent in a terminal failed state (off-session can't do
    //     3DS, so requires_action is one), or
    //   · a card error (402) / invalid request (400, 404) — Stripe charged nothing.
    // Everything else — 409 (an idempotent request still in flight), 429, 5xx,
    // an unreadable answer — is "we don't know": leave the row 'charging'.
    const terminalPi = ['requires_payment_method', 'requires_action', 'canceled'].includes(piStatus);
    const definiteNo = terminalPi || [400, 402, 404].includes(pr.status);
    if (!definiteNo) {
      // Keep the PaymentIntent we were handed so reconcile can look it up
      // directly instead of searching Stripe for it.
      if (pi?.id) {
        await admin.from('pos_charges').update({ stripe_payment_intent_id: pi.id })
          .eq('id', charge.id).eq('status', 'charging').is('stripe_payment_intent_id', null);
      }
      console.error('confirm-charge: unclear stripe answer, left charging', charge.id, pr.status, pr.body?.error?.code ?? piStatus);
      return json(PROCESSING, 202);
    }

    const reason = pr.body?.error?.decline_code || pr.body?.error?.code || piStatus || 'declined';
    await admin.from('pos_charges').update({
      status: 'failed',
      stripe_payment_intent_id: pi?.id ?? null,
      commission_amount: 0,
      net_amount: 0,
      failure_reason: String(reason).slice(0, 120),
    }).eq('id', charge.id).eq('status', 'charging');
    // Stripe's own wording stays in the logs; the member gets a plain answer.
    console.warn('confirm-charge: declined', charge.id, pr.status, pr.body?.error?.message ?? piStatus);
    return json({ ok: false, error: 'charge_failed', message: 'Card was declined' }, 402);
  } catch (e) {
    console.error('confirm-charge failed', String(e).slice(0, 300));
    // Claimed but crashed BEFORE Stripe was called → no money moved; release
    // it so the member can try again. After the call → leave it 'charging'
    // for reconcile (see above).
    if (claimedId && adminForRecovery && !stripeCalled) {
      try { await adminForRecovery.from('pos_charges').update({ status: 'pending' }).eq('id', claimedId).eq('status', 'charging'); } catch { /* best effort */ }
    }
    if (stripeCalled) return json(PROCESSING, 202);
    return json({ error: 'server_error', message: 'Something went wrong — try again.' }, 500);
  }
});
