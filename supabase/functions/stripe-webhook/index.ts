// Stripe webhook → keeps user_subscriptions in sync with billing.
// verify_jwt=false (Stripe calls it directly); we verify the Stripe signature
// with STRIPE_WEBHOOK_SECRET instead. Idempotent via billing_events.
// Config: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET
import { createClient } from 'npm:@supabase/supabase-js@2';

const enc = new TextEncoder();

// Verify Stripe's `Stripe-Signature` header without the SDK (Deno Web Crypto).
async function verify(payload: string, header: string, secret: string): Promise<boolean> {
  // A header carries one `t` and one or more `v1` (several while a secret is
  // being rolled) — any matching v1 is valid.
  const pairs = header.split(',').map((kv) => kv.trim().split('='));
  const t = pairs.find(([k]) => k === 't')?.[1];
  const v1s = pairs.filter(([k]) => k === 'v1').map(([, v]) => v);
  if (!t || v1s.length === 0) return false;
  // Reject stale signatures (replay protection) — 5-minute tolerance like Stripe's SDK.
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, enc.encode(`${t}.${payload}`));
  const expected = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return v1s.some((v1) => {
    // constant-time-ish compare
    if (expected.length !== v1.length) return false;
    let diff = 0;
    for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ v1.charCodeAt(i);
    return diff === 0;
  });
}

Deno.serve(async (req) => {
  try {
    // Two possible signers: the account webhook (STRIPE_WEBHOOK_SECRET) and the
    // Connect webhook (STRIPE_CONNECT_WEBHOOK_SECRET) — pos_charge PaymentIntents
    // fire on connected accounts and are delivered by a separate endpoint with
    // its own secret. Accept a signature valid under EITHER so scan-to-pay
    // settles instantly via the webhook instead of waiting for the reconcile
    // cron. Connect secret is optional (unset = same behavior as before).
    const secret = Deno.env.get('STRIPE_WEBHOOK_SECRET');
    const connectSecret = Deno.env.get('STRIPE_CONNECT_WEBHOOK_SECRET');
    if (!secret && !connectSecret) return new Response('not configured', { status: 200 });

    const sig = req.headers.get('Stripe-Signature') || '';
    const payload = await req.text();
    const signed = (secret && await verify(payload, sig, secret)) ||
                   (connectSecret && await verify(payload, sig, connectSecret));
    if (!signed) return new Response('bad signature', { status: 400 });

    const event = JSON.parse(payload);
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    // idempotency: skip if we've already processed this event id. Only a
    // unique violation means "seen before" — any other insert error is a real
    // fault, and answering 200 to it would lose the event for good.
    const { error: dupErr } = await admin.from('billing_events')
      .insert({ provider: 'stripe', event_id: event.id, type: event.type });
    if (dupErr?.code === '23505') return new Response('ok (dup)', { status: 200 });
    if (dupErr) return new Response('billing_events: ' + dupErr.message, { status: 500 });
    try {
      return await handle(event, admin);
    } catch (e) {
      // Let Stripe retry: forget the marker so the retry isn't taken for a duplicate.
      await admin.from('billing_events').delete().eq('provider', 'stripe').eq('event_id', event.id);
      throw e;
    }
  } catch (e) {
    return new Response((e as Error).message, { status: 500 });
  }
});

// deno-lint-ignore no-explicit-any
async function handle(event: any, admin: any): Promise<Response> {
  {

    const obj = event.data?.object ?? {};
    const meta = obj.metadata ?? {};
    const userId = meta.user_id;
    const tier = meta.tier;
    const passDays = parseInt(meta.pass_days ?? '', 10);

    // Scan-to-pay direct charge on a connected account → reconcile the pos_charge.
    // confirm-charge leaves a 'processing' PaymentIntent (Thai cards needing
    // OTP/3DS) as status='pending'; this is what flips it to succeeded/failed
    // once Stripe settles it async. The event fires ON the connected account
    // (event.account is set) and carries the charge_id we stamped on the PI.
    if (meta.kind === 'pos_charge' && meta.charge_id &&
        ['payment_intent.succeeded', 'payment_intent.payment_failed', 'payment_intent.canceled'].includes(event.type)) {
      const succeeded = event.type === 'payment_intent.succeeded';
      // Only advance a still-open row — never override a succeeded/refunded/declined charge.
      const { data: row } = await admin.from('pos_charges')
        .select('status').eq('id', meta.charge_id).maybeSingle();
      // 'charging' too: confirm-charge may have died between claiming the row and
      // recording the outcome, and Stripe's answer is the truth.
      if (row && (row.status === 'pending' || row.status === 'charging')) {
        await admin.from('pos_charges').update({
          status: succeeded ? 'succeeded' : 'failed',
          stripe_payment_intent_id: obj.id ?? null,
          ...(succeeded ? {} : { commission_amount: 0, net_amount: 0 }),
          failure_reason: succeeded ? null : (obj.last_payment_error?.message || event.type),
        }).eq('id', meta.charge_id);
      }
      return new Response('ok', { status: 200 });
    }

    // Paid venue packages (Boost / Featured) and event tickets were removed
    // (2026-09): nothing a venue pays for may affect where it appears, and
    // Events are gone. Their webhook branches went with them.

    // Card-on-file saved (scan-to-pay) → persist the payment method + last4
    // and make it the customer's default, so charge-on-scan can bill it.
    if (meta.kind === 'card_setup' && userId && event.type === 'checkout.session.completed' && obj.mode === 'setup' && obj.setup_intent) {
      const secret = Deno.env.get('STRIPE_SECRET_KEY')!;
      const sr = await fetch(`https://api.stripe.com/v1/setup_intents/${obj.setup_intent}?expand[]=payment_method`, {
        headers: { Authorization: `Bearer ${secret}` },
      });
      const si = await sr.json();
      // Stripe retries a non-2xx; a card that was saved but not recorded here
      // would leave the member unable to pay.
      if (!sr.ok) throw new Error('setup_intent fetch failed: ' + sr.status);
      const pm = si?.payment_method;
      if (sr.ok && pm?.id) {
        await admin.from('profiles').upsert({
          user_id: userId,
          stripe_default_pm_id: pm.id,
          stripe_card_last4: pm.card?.last4 ?? null,
        }, { onConflict: 'user_id' });
        if (obj.customer) {
          await fetch(`https://api.stripe.com/v1/customers/${obj.customer}`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({ 'invoice_settings[default_payment_method]': pm.id }).toString(),
          });
        }
      }
      return new Response('ok', { status: 200 });
    }

    const VALID_TIERS = ['pro'];

    // A completed Checkout is only money in hand once it says so (async
    // payment methods complete first and pay later).
    if (event.type === 'checkout.session.completed'
        && !['paid', 'no_payment_required'].includes(String(obj.payment_status ?? 'paid'))) {
      return new Response('ok (unpaid)', { status: 200 });
    }

    // A subscription event only ever touches the row it is about. Upgrading
    // cancels the old subscription below, and its 'deleted' event must not
    // drop the member who now pays for the new one; nor may a Stripe event
    // overwrite Pro that comes from Apple, a referral or Routte 100.
    const sameSub = (q: any) => q.eq('user_id', userId).eq('provider', 'stripe').eq('provider_subscription_id', obj.id);

    // Trip Pass — one-time payment, time-limited grant.
    if (event.type === 'checkout.session.completed' && obj.mode === 'payment' && userId && passDays > 0) {
      const passTier = VALID_TIERS.includes(tier) ? tier : 'pro';
      // Don't clobber an ongoing (no-expiry) subscription — a Trip Pass may only lift free users.
      const { data: existing } = await admin.from('user_subscriptions')
        .select('tier,status,expires_at').eq('user_id', userId).maybeSingle();
      const hasOngoing = !!existing && existing.status === 'active' && !existing.expires_at
        && VALID_TIERS.includes(existing.tier);
      if (!hasOngoing) {
        const expires = new Date(Date.now() + passDays * 86400_000).toISOString();
        await admin.from('user_subscriptions').upsert({
          user_id: userId,
          tier: passTier,
          status: 'active',
          provider: 'stripe',
          provider_subscription_id: obj.payment_intent ?? obj.id ?? null,
          expires_at: expires,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'user_id' });
      }
    } else if (['checkout.session.completed', 'customer.subscription.updated', 'customer.subscription.created'].includes(event.type) && userId && VALID_TIERS.includes(tier)) {
      // Reject unknown/absent tier — never grant a paid tier off malformed metadata.
      // A completed Checkout means paid+active; subscription.* events carry the
      // REAL status — a failed renewal (past_due/unpaid) must NOT keep granting
      // the tier as 'active' until a possibly-missed 'deleted' event arrives.
      const subStatus = event.type === 'checkout.session.completed' ? 'active' : String(obj.status ?? '');
      if (subStatus === 'active' || subStatus === 'trialing') {
        const newSubId = obj.subscription ?? obj.id ?? null;
        // Double-billing guard: if the member already has a DIFFERENT active
        // Stripe subscription, cancel the old one now that the new one is live.
        // This lets an upgrade (Routter→Vanguard) go through Checkout normally
        // without leaving two subscriptions billing in parallel. Best-effort —
        // the webhook must still 200 even if the cancel call fails.
        const { data: prevSub } = await admin.from('user_subscriptions')
          .select('provider_subscription_id').eq('user_id', userId).maybeSingle();
        const oldSub = prevSub?.provider_subscription_id;
        if (oldSub && oldSub.startsWith('sub_') && oldSub !== newSubId) {
          const apiKey = Deno.env.get('STRIPE_SECRET_KEY');
          if (apiKey) {
            await fetch(`https://api.stripe.com/v1/subscriptions/${oldSub}`, {
              method: 'DELETE', headers: { Authorization: `Bearer ${apiKey}` },
            }).catch(() => { /* best effort */ });
          }
        }
        await admin.from('user_subscriptions').upsert({
          user_id: userId,
          tier,
          status: 'active',
          provider: 'stripe',
          provider_subscription_id: newSubId,
          current_period_end: obj.current_period_end ? new Date(obj.current_period_end * 1000).toISOString() : null,
          expires_at: null, // ongoing subscription — no expiry
          updated_at: new Date().toISOString(),
        }, { onConflict: 'user_id' });
      } else if (subStatus === 'past_due' || subStatus === 'unpaid' || subStatus === 'incomplete') {
        // Payment is failing — stop granting the tier as active, but don't hard
        // cancel (Stripe is still retrying; a successful retry re-activates above).
        await sameSub(admin.from('user_subscriptions').update({
          status: subStatus, updated_at: new Date().toISOString(),
        }));
      } else {
        // canceled / incomplete_expired / unpaid-final → drop to free.
        await sameSub(admin.from('user_subscriptions').update({
          tier: 'free', status: 'canceled', updated_at: new Date().toISOString(),
        }));
      }
    } else if (event.type === 'customer.subscription.deleted' && userId) {
      await sameSub(admin.from('user_subscriptions').update({ tier: 'free', status: 'canceled', updated_at: new Date().toISOString() }));
    }

    return new Response('ok', { status: 200 });
  }
}
