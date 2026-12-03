// Stripe webhook → keeps user_subscriptions in sync with billing.
// verify_jwt=false (Stripe calls it directly); we verify the Stripe signature
// with STRIPE_WEBHOOK_SECRET instead. Idempotent via billing_events.
// Config: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET
import { createClient } from 'npm:@supabase/supabase-js@2';
import { passAction } from '../_shared/passPayment.ts';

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

    // Idempotency. The marker records whether the event FINISHED, not just
    // that it arrived: a crash or timeout mid-way leaves it 'processing', and
    // Stripe's retry then runs it again instead of being taken for a duplicate.
    const { error: dupErr } = await admin.from('billing_events')
      .insert({ provider: 'stripe', event_id: event.id, type: event.type, status: 'processing' });
    if (dupErr && dupErr.code !== '23505') {
      console.error('stripe-webhook billing_events insert failed', dupErr.message);
      return new Response('error', { status: 500 });
    }
    if (dupErr) {
      const { data: seen } = await admin.from('billing_events')
        .select('status, created_at').eq('provider', 'stripe').eq('event_id', event.id).maybeSingle();
      if (!seen || seen.status === 'done') return new Response('ok (dup)', { status: 200 });
      // Another delivery may still be working on it; ask Stripe to come back.
      if (Date.now() - Date.parse(seen.created_at) < 5 * 60_000) return new Response('in progress', { status: 409 });
    }
    const markDone = () => admin.from('billing_events')
      .update({ status: 'done', done_at: new Date().toISOString() })
      .eq('provider', 'stripe').eq('event_id', event.id);
    try {
      const res = await handle(event, admin);
      if (res.status < 500) await markDone();
      return res;
    } catch (e) {
      // Let Stripe retry: forget the marker so the retry isn't taken for a duplicate.
      await admin.from('billing_events').delete().eq('provider', 'stripe').eq('event_id', event.id);
      throw e;
    }
  } catch (e) {
    // Detail in the logs; Stripe only needs the status to retry.
    console.error('stripe-webhook failed', String((e as Error)?.message ?? e).slice(0, 300));
    return new Response('error', { status: 500 });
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

    // Route Pass (guest checkout from pass-checkout). PromptPay and other
    // async methods complete first and settle later, so both events can pay.
    // Only the Checkout events: the PaymentIntent copies this metadata onto its
    // charge, and a refund made in the Stripe dashboard must reach the branch below.
    if (meta.kind === 'pass_order' && meta.order_id && String(event.type).startsWith('checkout.session.')) {
      return await handlePassOrder(event, obj, meta.order_id, admin);
    }
    if (event.type === 'charge.refunded' && obj.payment_intent) {
      const { data: po } = await admin.from('pass_orders').select('id, amount_satang')
        .eq('stripe_payment_intent_id', obj.payment_intent).maybeSingle();
      if (po) {
        const refunded = Number(obj.amount_refunded ?? 0);
        await admin.from('pass_orders').update({
          refunded_satang: refunded,
          ...(refunded >= Number(po.amount_satang) ? { status: 'refunded' } : {}),
        }).eq('id', po.id);
        // Same as pass-refund: the partner's commission follows the money back.
        const { error: cbErr } = await admin.rpc('_pass_apply_refund_clawback', { p_order_id: po.id });
        if (cbErr) throw new Error('pass clawback failed: ' + cbErr.message);
        return new Response('ok', { status: 200 });
      }
    }

    // Scan-to-pay direct charge on a connected account → reconcile the pos_charge.
    // confirm-charge leaves a 'processing' PaymentIntent (Thai cards needing
    // OTP/3DS) as status='pending'; this is what flips it to succeeded/failed
    // once Stripe settles it async. The event fires ON the connected account
    // (event.account is set) and carries the charge_id we stamped on the PI.
    if (meta.kind === 'pos_charge' && meta.charge_id &&
        ['payment_intent.succeeded', 'payment_intent.payment_failed', 'payment_intent.canceled'].includes(event.type)) {
      const succeeded = event.type === 'payment_intent.succeeded';
      const { data: row } = await admin.from('pos_charges')
        .select('status, amount, bill_amount, discount_amount, commission_pct').eq('id', meta.charge_id).maybeSingle();
      if (!row) return new Response('ok (no row)', { status: 200 });
      // Open rows ('pending' / 'charging' — confirm-charge may have died
      // between claiming the row and recording the outcome) take Stripe's
      // answer either way. A success is also the truth for a row we already
      // wrote off as failed/declined (an unclear answer, an expired request):
      // the money moved, so the venue is owed it. Never a refunded or disputed
      // row, and a failure never overrides anything settled.
      const open = row.status === 'pending' || row.status === 'charging';
      const revive = succeeded && (row.status === 'failed' || row.status === 'declined');
      if (open || revive) {
        // A failed row had its amounts zeroed — work them out again from the
        // BILL, exactly as request-charge did (both percentages come off the
        // bill; `amount` is what the card was charged, after any discount).
        const bill = Number(row.bill_amount ?? row.amount);
        const discount = Number(row.discount_amount ?? 0);
        const commission = Math.round(bill * Number(row.commission_pct ?? 10)) / 100;
        const net = Math.round((bill - discount - commission) * 100) / 100;
        const { error: upErr } = await admin.from('pos_charges').update({
          status: succeeded ? 'succeeded' : 'failed',
          stripe_payment_intent_id: obj.id ?? null,
          ...(succeeded
            ? (revive ? { commission_amount: commission, net_amount: net } : {})
            : { commission_amount: 0, net_amount: 0 }),
          failure_reason: succeeded ? null : (obj.last_payment_error?.code || event.type),
        }).eq('id', meta.charge_id).eq('status', row.status);
        // Throw so the billing_events marker is dropped and Stripe redelivers.
        if (upErr) throw new Error('pos_charge update failed: ' + upErr.message);
        if (revive) console.warn('stripe-webhook: pos_charge revived to succeeded', meta.charge_id, 'was', row.status);
      }
      return new Response('ok', { status: 200 });
    }

    // Money taken back after a scan-to-pay charge: a refund made in the Stripe
    // dashboard (refund-pos-charge's own refunds land here too), or a dispute
    // the member opened with their bank. The venue is owed nothing for it, so
    // the row stops being 'succeeded' and payout-merchants never sweeps it.
    // If it was ALREADY paid out, the venue has the money: the row keeps its
    // amounts as the record of what was transferred and is flagged for a
    // person (needs_review) — nothing claws a transfer back automatically.
    if (event.type === 'charge.refunded' || event.type === 'charge.dispute.created') {
      const piId = typeof obj.payment_intent === 'string' ? obj.payment_intent : obj.payment_intent?.id;
      if (!piId) return new Response('ok (no pi)', { status: 200 });
      const { data: row } = await admin.from('pos_charges')
        .select('id, status, payout_id').eq('stripe_payment_intent_id', piId).maybeSingle();
      if (!row) return new Response('ok (not a pos charge)', { status: 200 });
      const dispute = event.type === 'charge.dispute.created';
      // charge.refunded also fires for a PARTIAL refund; that leaves the row
      // succeeded but a person has to settle the difference.
      const full = dispute || obj.refunded === true;
      const paidOut = !!row.payout_id;
      const target = dispute ? 'disputed' : 'refunded';
      if (row.status === target) return new Response('ok', { status: 200 });
      const reason = dispute ? `dispute: ${obj.reason || 'opened'}` : (full ? 'refunded in Stripe' : 'partial refund in Stripe');
      // A dispute is always a person's job: it can still be won, and then the
      // venue is owed its share again (nothing here handles dispute.closed).
      const review = dispute || paidOut || !full;
      const { error: upErr } = await admin.from('pos_charges').update({
        ...(full ? { status: target } : {}),
        ...(full && !paidOut ? { commission_amount: 0, net_amount: 0 } : {}),
        ...(review ? { needs_review: true } : {}),
        failure_reason: paidOut ? `${reason} after payout ${row.payout_id}` : reason,
      }).eq('id', row.id);
      if (upErr) throw new Error('pos_charge update failed: ' + upErr.message);
      if (review) console.error('stripe-webhook: pos_charge needs review', row.id, reason, paidOut ? `payout ${row.payout_id}` : '');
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
      // A pass never shortens what the member already has: an active Pro row
      // with no expiry, or one that runs past this pass, stays exactly as it
      // is (expiry AND provider — a Routte 100 / Apple / referral grant keeps
      // ownership, so its own provider's events still find it).
      const expires = new Date(Date.now() + passDays * 86400_000).toISOString();
      const { data: existing } = await admin.from('user_subscriptions')
        .select('tier,status,expires_at').eq('user_id', userId).maybeSingle();
      const keepsLonger = !!existing && existing.status === 'active' && VALID_TIERS.includes(existing.tier)
        && (!existing.expires_at || new Date(existing.expires_at).getTime() >= new Date(expires).getTime());
      if (!keepsLonger) {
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


// ---------------------------------------------------------------- Route Pass
async function handlePassOrder(event: any, obj: any, orderId: string, admin: any): Promise<Response> {
  const { data: order } = await admin.from('pass_orders')
    .select('id, status, buyer_email, buyer_name, locale, access_token_enc, route_id, pass_routes(title_th, title_en, valid_days)')
    .eq('id', orderId).maybeSingle();
  if (!order) return new Response('ok (unknown order)', { status: 200 });

  const action = passAction(event.type, obj.payment_status, order.status);
  if (action === 'expire') {
    await admin.from('pass_orders').update({ status: 'expired' }).eq('id', order.id).eq('status', 'pending');
    return new Response('ok', { status: 200 });
  }
  if (action !== 'pay') return new Response(`ok (${action})`, { status: 200 });

  const now = new Date();
  const validDays = Number(order.pass_routes?.valid_days ?? 30);
  const bangkokDate = new Date(now.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
  const { data: marked, error } = await admin.from('pass_orders').update({
    status: 'paid',
    paid_at: now.toISOString(),
    valid_from: bangkokDate,
    expires_at: new Date(now.getTime() + validDays * 86_400_000).toISOString(),
    stripe_payment_intent_id: obj.payment_intent ?? null,
  }).eq('id', order.id).in('status', ['pending', 'expired']).select('id');
  if (error) throw new Error(`pass order update failed: ${error.message}`);
  // Only the delivery that actually marked it paid sends the email.
  if (!marked?.length) return new Response('ok (already handled)', { status: 200 });

  // The wallet link goes out once; a failed email is logged, not retried by Stripe.
  try {
    const { openToken } = await import('../_shared/passToken.ts');
    const { sendEmail } = await import('../_shared/email.ts');
    const { passLinks, passEmailHtml } = await import('../_shared/passEmail.ts');
    const token = await openToken(order.access_token_enc);
    const site = Deno.env.get('SITE_URL') || 'https://routte.to';
    const th = order.locale === 'th';
    const title = (th ? order.pass_routes?.title_th : order.pass_routes?.title_en) ?? '';
    const subject = th ? `บัตรเส้นทางของคุณ: ${title}` : `Your Route Pass: ${title}`;
    // Both the https link and the routte:// link (opens the app when installed).
    const html = passEmailHtml(th ? 'th' : 'en', title, passLinks(site, token));
    const r = await sendEmail(order.buyer_email, subject, html);
    if (!r.sent) console.error('pass email not sent', order.id, r.error);
  } catch (e) {
    console.error('pass email failed', order.id, String((e as Error)?.message ?? e).slice(0, 200));
  }
  return new Response('ok', { status: 200 });
}
