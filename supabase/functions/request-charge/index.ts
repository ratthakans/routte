// Step 1 of member-approved payment: the merchant scans the passport QR and
// enters the bill. This validates everything and records a PENDING charge, but
// moves NO money — the member must approve it on their own phone (see
// confirm-charge). The pending row is the realtime coordination point.
// Config: STRIPE_SECRET_KEY (only to read commission), PUSH_SECRET (member ping)
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return json({ error: 'Unauthorized' }, 401);
    const url = Deno.env.get('SUPABASE_URL')!;
    const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: 'Unauthorized' }, 401);

    // `amount` is the BILL, before the member discount.
    const { token, poi_id, amount } = await req.json();
    const bill = Math.round(Number(amount) * 100) / 100;
    if (!token || !poi_id) return json({ error: 'token and poi_id required' }, 400);
    // No minimum any more. The point of the product is that scanning always
    // works — a ฿60 coffee is the common case in Nimman, and a floor that
    // excluded it made the whole feature unusable at exactly the venues we have.
    // Stripe won't charge less than ฿10 in THB; a smaller bill would only fail
    // after the member had approved it.
    const MIN_CHARGE = Math.max(10, Number(Deno.env.get('POS_MIN_CHARGE') ?? '10'));
    const MAX_CHARGE = Number(Deno.env.get('POS_MAX_CHARGE') ?? '100000');
    if (!(bill >= MIN_CHARGE && bill <= MAX_CHARGE)) {
      return json({ error: 'amount_out_of_range', message: `Amount must be ฿${MIN_CHARGE}–฿${MAX_CHARGE.toLocaleString()}` }, 400);
    }

    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    // Scan-to-pay charges land in the ØRIONS platform balance (see confirm-charge),
    // NOT the venue's own Stripe account — so a venue can accept payments before it
    // has finished (or even started) Stripe Connect onboarding. All we need here is
    // the commission rate: use the venue's stored rate if it has an account row,
    // else the platform default. What the venue is owed is tracked in pos_charges
    // and settled later by payout-merchants (Transfer on ØRIONS's cycle).
    const { data: msa } = await admin.from('merchant_stripe_accounts')
      .select('commission_pct').eq('poi_id', poi_id).maybeSingle();
    // 10% is the GP Routte promises venues (partner site, terms, merchant app).
    // The fallback was 5, so a venue charging before Stripe onboarding (no
    // merchant_stripe_accounts row yet) paid a different rate than it was told.
    const commissionPct = Number(msa?.commission_pct ?? Deno.env.get('POS_COMMISSION_PCT') ?? '10');
    // No automatic member discount (decided 2026-09-26): a venue gives up only
    // Routte's GP on a bill paid through the app. Perks are the venue's own
    // choice and are redeemed separately.
    const discountPct = 0;

    // Resolve + burn the scanned token (as the merchant → enforces venue ownership).
    const { data: resolved, error: rpcErr } = await userClient.rpc('resolve_pay_token', { p_token: token, p_poi_id: poi_id });
    // resolve_pay_token raises short codes (not_your_venue, …) — pass those
    // through; anything else is an internal message and stays in the logs.
    if (rpcErr) {
      console.warn('request-charge: resolve_pay_token failed', rpcErr.message);
      return json({ error: /^[a-z_]{3,40}$/.test(rpcErr.message) ? rpcErr.message : 'invalid_token' }, 400);
    }
    if (!resolved?.ok) return json({ error: resolved?.reason || 'invalid_token' }, 400);
    const memberId: string = resolved.member_id;

    // Member must have a card saved.
    const { data: prof } = await admin.from('profiles')
      .select('stripe_customer_id, stripe_default_pm_id').eq('user_id', memberId).maybeSingle();
    if (!prof?.stripe_customer_id || !prof?.stripe_default_pm_id) {
      return json({ error: 'no_card', message: 'Member has no card saved — ask them to add one in Routte → Profile' }, 400);
    }

    const { data: poi } = await admin.from('pois').select('name').eq('id', poi_id).maybeSingle();

    // bill 100 → member pays 100, Routte keeps 10, venue is owed 90.
    // Both percentages are taken off the BILL, so the venue's 15% is exactly
    // that regardless of how the two parts are split. No commission floor: it
    // turned a ฿60 coffee into a 40%+ take, which is not a business anyone
    // would sign up for.
    const discount = Math.round(bill * discountPct) / 100;
    const charged = Math.round((bill - discount) * 100) / 100;
    const commission = Math.round(bill * commissionPct) / 100;
    const net = Math.round((bill - discount - commission) * 100) / 100;

    // Record the PENDING charge — the member's realtime subscription fires on
    // this insert and shows the approval sheet. No Stripe call yet.
    // `amount` is what the card gets charged, so everything downstream
    // (confirm-charge, refunds, reconciliation) keeps working unchanged.
    const { data: row, error: insErr } = await admin.from('pos_charges').insert({
      poi_id, member_id: memberId, amount: charged, currency: 'thb',
      bill_amount: bill, discount_pct: discountPct, discount_amount: discount,
      status: 'pending', poi_name: poi?.name ?? null,
      commission_pct: commissionPct, commission_amount: commission, net_amount: net,
      requested_at: new Date().toISOString(),
    }).select('id').single();
    if (insErr || !row) {
      console.error('request-charge: insert failed', insErr?.message);
      return json({ error: 'insert_failed', message: 'Could not start the charge — try again.' }, 400);
    }

    // Nudge the member (best-effort) in case the app is backgrounded.
    const push = Deno.env.get('PUSH_SECRET');
    if (push) {
      fetch(`${url}/functions/v1/send-push`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-push-secret': push },
        body: JSON.stringify({
          user_id: memberId,
          title: `Approve ฿${charged.toLocaleString()}?`,
          body: `${poi?.name || 'A venue'} — open Routte to confirm.`,
        }),
      }).catch(() => {});
    }

    return json({
      ok: true, charge_id: row.id,
      amount: charged, bill_amount: bill, discount_amount: discount, net_amount: net,
      member_name: resolved.member_name,
    });
  } catch (e) {
    console.error('request-charge failed', String((e as Error)?.message ?? e).slice(0, 300));
    return json({ error: 'server_error', message: 'Something went wrong — try again.' }, 500);
  }
});
