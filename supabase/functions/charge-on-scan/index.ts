// The moment of payment: merchant scans the member's passport QR, enters the
// bill amount, and this charges the member's saved card via a Stripe DIRECT
// charge on the venue's own connected account — the only charge type Stripe
// supports for a Thailand-registered platform (separate charges & transfers
// and destination charges are both unsupported for TH; confirmed with
// Stripe support 2026-07-10). The platform's cut moves automatically via
// application_fee_amount in the same transaction — no "hold and batch
// transfer later" step needed.
//
// A member's card lives on the PLATFORM's Customer (so one saved card works
// everywhere). Charging it on a DIFFERENT (connected) account requires
// cloning the Customer + PaymentMethod onto that account first — a one-time
// call per member×venue pair, cached in pos_payment_method_clones.
//
// Token semantics: resolve_pay_token runs AS THE MERCHANT (their JWT) and
// enforces venue ownership + rate limit + atomic single-use claim — the same
// anti-replay guarantees as perk verification.
// Config: STRIPE_SECRET_KEY, PUSH_SECRET (optional, for the member receipt push)
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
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

    const { token, poi_id, amount } = await req.json();
    const amt = Math.round(Number(amount) * 100) / 100; // THB, 2dp
    if (!token || !poi_id) return json({ error: 'token and poi_id required' }, 400);
    // Unit economics: Routte absorbs the Stripe processing fee (~3.65% + ฿11),
    // so a 10% commission breaks even around a ฿173 bill. Guard rails:
    // bills below MIN_CHARGE are refused (cash/PromptPay territory), and the
    // commission has an absolute floor so no charge is processed at a loss.
    const MIN_CHARGE = Number(Deno.env.get('POS_MIN_CHARGE') ?? '150');
    if (!(amt >= MIN_CHARGE && amt <= 50000)) {
      return json({ error: 'amount_out_of_range', message: `Amount must be ฿${MIN_CHARGE}–฿50,000` }, 400);
    }

    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    // Stripe helper — pass acctHeader to target a connected account (direct charge).
    const stripe = (path: string, form: URLSearchParams, acctHeader?: string, method = 'POST') =>
      fetch(`https://api.stripe.com/v1${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${secret}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          ...(acctHeader ? { 'Stripe-Account': acctHeader } : {}),
        },
        body: form.toString(),
      }).then(async (r) => ({ ok: r.ok, status: r.status, body: await r.json() }));

    // 1 · venue must have opted into payments AND completed onboarding — checked
    // BEFORE the token is burned, so an un-ready venue doesn't cost the member
    // a QR refresh. charges_enabled is required for a direct charge to work.
    const { data: msa } = await admin.from('merchant_stripe_accounts')
      .select('stripe_account_id, commission_pct, charges_enabled').eq('poi_id', poi_id).maybeSingle();
    if (!msa) return json({ error: 'not_onboarded', message: 'Venue has not enabled Routte payments yet' }, 400);
    if (!msa.charges_enabled) return json({ error: 'not_ready', message: 'Venue is still completing Stripe onboarding' }, 400);

    // 2 · resolve + burn the scanned token (as the merchant — enforces ownership)
    const { data: resolved, error: rpcErr } = await userClient.rpc('resolve_pay_token', {
      p_token: token, p_poi_id: poi_id,
    });
    if (rpcErr) return json({ error: rpcErr.message }, 400);
    if (!resolved?.ok) return json({ error: resolved?.reason || 'invalid_token' }, 400);
    const memberId: string = resolved.member_id;

    // 3 · member must have a card on file (saved on the platform account)
    const { data: prof } = await admin.from('profiles')
      .select('stripe_customer_id, stripe_default_pm_id, stripe_card_last4')
      .eq('user_id', memberId).maybeSingle();
    if (!prof?.stripe_customer_id || !prof?.stripe_default_pm_id) {
      return json({ error: 'no_card', message: 'Member has no card saved — ask them to add one in Routte → Profile' }, 400);
    }

    const acctId = msa.stripe_account_id;

    // 4 · resolve (or create) the cloned Customer + PaymentMethod on the
    // venue's connected account. Cached so a returning member skips this.
    let cloneCustomer: string, clonePm: string;
    const { data: cached } = await admin.from('pos_payment_method_clones')
      .select('cloned_customer_id, cloned_pm_id').eq('member_id', memberId).eq('stripe_account_id', acctId).maybeSingle();

    if (cached) {
      cloneCustomer = cached.cloned_customer_id;
      clonePm = cached.cloned_pm_id;
    } else {
      // (a) a customer ON the connected account to attach the cloned card to
      const cf = new URLSearchParams();
      cf.set('metadata[member_id]', memberId);
      const cr = await stripe('/customers', cf, acctId);
      if (!cr.ok) return json({ error: cr.body?.error?.message || 'stripe_error', stage: 'clone_customer' }, 400);
      cloneCustomer = cr.body.id;

      // (b) clone the PLATFORM card onto the connected account — POST
      // /payment_methods with the connected account's Stripe-Account header
      // and the PLATFORM customer + payment method ids in the body.
      const clf = new URLSearchParams();
      clf.set('customer', prof.stripe_customer_id);
      clf.set('payment_method', prof.stripe_default_pm_id);
      const clr = await stripe('/payment_methods', clf, acctId);
      if (!clr.ok) return json({ error: clr.body?.error?.message || 'stripe_error', stage: 'clone_payment_method' }, 400);
      clonePm = clr.body.id;

      // (c) attach the cloned card to the connected customer (enables reuse)
      const atf = new URLSearchParams();
      atf.set('customer', cloneCustomer);
      const atr = await stripe(`/payment_methods/${clonePm}/attach`, atf, acctId);
      if (!atr.ok) return json({ error: atr.body?.error?.message || 'stripe_error', stage: 'attach_cloned_pm' }, 400);

      await admin.from('pos_payment_method_clones').upsert({
        member_id: memberId, stripe_account_id: acctId,
        cloned_customer_id: cloneCustomer, cloned_pm_id: clonePm,
      });
    }

    const { data: poi } = await admin.from('pois').select('name').eq('id', poi_id).maybeSingle();
    // Commission = pct of bill with an absolute floor (covers the Stripe fee
    // Routte absorbs), never exceeding the bill itself.
    const COMMISSION_FLOOR = Number(Deno.env.get('POS_COMMISSION_FLOOR') ?? '25');
    const pctCommission = Math.round(amt * Number(msa.commission_pct)) / 100;
    const commission = Math.min(amt, Math.max(pctCommission, COMMISSION_FLOOR));
    const net = Math.round((amt - commission) * 100) / 100;

    // 5 · direct charge — created ON the connected account, platform's cut
    // carved out automatically via application_fee_amount in this one call.
    const pf = new URLSearchParams();
    pf.set('amount', String(Math.round(amt * 100))); // satang
    pf.set('currency', 'thb');
    pf.set('customer', cloneCustomer);
    pf.set('payment_method', clonePm);
    pf.set('off_session', 'true');
    pf.set('confirm', 'true');
    pf.set('application_fee_amount', String(Math.round(commission * 100)));
    pf.set('description', `Routte pay · ${poi?.name || 'venue'}`);
    pf.set('metadata[kind]', 'pos_charge');
    pf.set('metadata[poi_id]', poi_id);
    pf.set('metadata[member_id]', memberId);
    const pr = await stripe('/payment_intents', pf, acctId);
    const succeeded = pr.ok && pr.body.status === 'succeeded';

    // 6 · record the charge — success or failure — so books always match Stripe
    const { data: row } = await admin.from('pos_charges').insert({
      poi_id, member_id: memberId, amount: amt, currency: 'thb',
      stripe_payment_intent_id: pr.body?.id ?? null,
      status: succeeded ? 'succeeded' : 'failed',
      commission_pct: msa.commission_pct,
      commission_amount: succeeded ? commission : 0,
      net_amount: succeeded ? net : 0,
      // Direct charges settle to the CONNECTED account's Stripe balance
      // immediately (Routte owes nothing further) — but the money hasn't
      // reached their bank yet. payout_id stays null until the nightly
      // payout-merchants sweep pushes their Stripe balance to their bank on
      // our schedule; it then marks every charge in that sweep.
      payout_id: null,
      failure_reason: succeeded ? null : (pr.body?.error?.message || pr.body?.last_payment_error?.message || pr.body?.status || 'declined'),
    }).select('id').single();

    if (!succeeded) {
      return json({ ok: false, error: 'charge_failed', message: pr.body?.error?.message || 'Card was declined' }, 402);
    }

    // 7 · best-effort receipt push to the member
    const push = Deno.env.get('PUSH_SECRET');
    if (push) {
      fetch(`${url}/functions/v1/send-push`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-push-secret': push },
        body: JSON.stringify({
          user_id: memberId,
          title: `Paid ฿${amt.toLocaleString()} ✓`,
          body: `${poi?.name || 'Venue'} — charged to your card ····${prof.stripe_card_last4 || ''}`,
        }),
      }).catch(() => {});
    }

    return json({
      ok: true, charge_id: row?.id, amount: amt,
      member_name: resolved.member_name, card_last4: prof.stripe_card_last4,
    });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
