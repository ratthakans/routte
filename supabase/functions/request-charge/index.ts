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

    const { token, poi_id, amount } = await req.json();
    const amt = Math.round(Number(amount) * 100) / 100;
    if (!token || !poi_id) return json({ error: 'token and poi_id required' }, 400);
    const MIN_CHARGE = Number(Deno.env.get('POS_MIN_CHARGE') ?? '150');
    const MAX_CHARGE = Number(Deno.env.get('POS_MAX_CHARGE') ?? '100000');
    if (!(amt >= MIN_CHARGE && amt <= MAX_CHARGE)) {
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
    const commissionPct = Number(msa?.commission_pct ?? Deno.env.get('POS_COMMISSION_PCT') ?? '10');

    // Resolve + burn the scanned token (as the merchant → enforces venue ownership).
    const { data: resolved, error: rpcErr } = await userClient.rpc('resolve_pay_token', { p_token: token, p_poi_id: poi_id });
    if (rpcErr) return json({ error: rpcErr.message }, 400);
    if (!resolved?.ok) return json({ error: resolved?.reason || 'invalid_token' }, 400);
    const memberId: string = resolved.member_id;

    // Member must have a card saved.
    const { data: prof } = await admin.from('profiles')
      .select('stripe_customer_id, stripe_default_pm_id').eq('user_id', memberId).maybeSingle();
    if (!prof?.stripe_customer_id || !prof?.stripe_default_pm_id) {
      return json({ error: 'no_card', message: 'Member has no card saved — ask them to add one in Routte → Profile' }, 400);
    }

    const { data: poi } = await admin.from('pois').select('name').eq('id', poi_id).maybeSingle();
    const COMMISSION_FLOOR = Number(Deno.env.get('POS_COMMISSION_FLOOR') ?? '25');
    const commission = Math.min(amt, Math.max(Math.round(amt * commissionPct) / 100, COMMISSION_FLOOR));
    const net = Math.round((amt - commission) * 100) / 100;

    // Record the PENDING charge — the member's realtime subscription fires on
    // this insert and shows the approval sheet. No Stripe call yet.
    const { data: row, error: insErr } = await admin.from('pos_charges').insert({
      poi_id, member_id: memberId, amount: amt, currency: 'thb',
      status: 'pending', poi_name: poi?.name ?? null,
      commission_pct: commissionPct, commission_amount: commission, net_amount: net,
      requested_at: new Date().toISOString(),
    }).select('id').single();
    if (insErr || !row) return json({ error: insErr?.message || 'insert_failed' }, 400);

    // Nudge the member (best-effort) in case the app is backgrounded.
    const push = Deno.env.get('PUSH_SECRET');
    if (push) {
      fetch(`${url}/functions/v1/send-push`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-push-secret': push },
        body: JSON.stringify({ user_id: memberId, title: `Approve ฿${amt.toLocaleString()}?`, body: `${poi?.name || 'A venue'} is asking to charge your card — open Routte to confirm.` }),
      }).catch(() => {});
    }

    return json({ ok: true, charge_id: row.id, amount: amt, member_name: resolved.member_name });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
