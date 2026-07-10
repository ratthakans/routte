// The moment of payment: merchant scans the member's passport QR, enters the
// bill amount, and this charges the member's saved card into ROUTTE's Stripe
// balance ("separate charges & transfers" — the venue is paid tonight by
// payout-merchants, net of commission).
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
    if (!(amt >= 20 && amt <= 50000)) return json({ error: 'amount must be ฿20–฿50,000' }, 400);

    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    // 1 · venue must have opted into payments — checked BEFORE the token is
    // burned, so a not-onboarded venue doesn't cost the member a QR refresh.
    const { data: msa } = await admin.from('merchant_stripe_accounts')
      .select('commission_pct').eq('poi_id', poi_id).maybeSingle();
    if (!msa) return json({ error: 'not_onboarded', message: 'Venue has not enabled Routte payments yet' }, 400);

    // 2 · resolve + burn the scanned token (as the merchant — enforces ownership)
    const { data: resolved, error: rpcErr } = await userClient.rpc('resolve_pay_token', {
      p_token: token, p_poi_id: poi_id,
    });
    if (rpcErr) return json({ error: rpcErr.message }, 400);
    if (!resolved?.ok) return json({ error: resolved?.reason || 'invalid_token' }, 400);
    const memberId: string = resolved.member_id;

    // 3 · member must have a card on file
    const { data: prof } = await admin.from('profiles')
      .select('stripe_customer_id, stripe_default_pm_id, stripe_card_last4')
      .eq('user_id', memberId).maybeSingle();
    if (!prof?.stripe_customer_id || !prof?.stripe_default_pm_id) {
      return json({ error: 'no_card', message: 'Member has no card saved — ask them to add one in Routte → Profile' }, 400);
    }

    const { data: poi } = await admin.from('pois').select('name').eq('id', poi_id).maybeSingle();
    const commission = Math.round(amt * Number(msa.commission_pct)) / 100; // pct of amt, 2dp
    const net = Math.round((amt - commission) * 100) / 100;

    // 4 · charge the card, off-session, into the platform balance
    const pf = new URLSearchParams();
    pf.set('amount', String(Math.round(amt * 100))); // satang
    pf.set('currency', 'thb');
    pf.set('customer', prof.stripe_customer_id);
    pf.set('payment_method', prof.stripe_default_pm_id);
    pf.set('off_session', 'true');
    pf.set('confirm', 'true');
    pf.set('description', `Routte pay · ${poi?.name || 'venue'}`);
    pf.set('metadata[kind]', 'pos_charge');
    pf.set('metadata[poi_id]', poi_id);
    pf.set('metadata[member_id]', memberId);
    const pr = await fetch('https://api.stripe.com/v1/payment_intents', {
      method: 'POST',
      headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: pf.toString(),
    });
    const pi = await pr.json();
    const succeeded = pr.ok && pi.status === 'succeeded';

    // 5 · record the charge — success or failure — so books always match Stripe
    const { data: row } = await admin.from('pos_charges').insert({
      poi_id, member_id: memberId, amount: amt, currency: 'thb',
      stripe_payment_intent_id: pi?.id ?? null,
      status: succeeded ? 'succeeded' : 'failed',
      commission_pct: msa.commission_pct,
      commission_amount: succeeded ? commission : 0,
      net_amount: succeeded ? net : 0,
      failure_reason: succeeded ? null : (pi?.error?.message || pi?.last_payment_error?.message || pi?.status || 'declined'),
    }).select('id').single();

    if (!succeeded) {
      return json({ ok: false, error: 'charge_failed', message: pi?.error?.message || 'Card was declined' }, 402);
    }

    // 6 · best-effort receipt push to the member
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
