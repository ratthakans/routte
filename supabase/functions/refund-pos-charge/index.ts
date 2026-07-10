// Undo a scan-to-pay charge: full refund of a direct charge, issued ON the
// venue's connected account, with refund_application_fee=true so Routte's
// commission goes back too — the member is made completely whole and neither
// side keeps money from a mistaken bill.
// Caller: the venue owner (their JWT) or an admin.
// Config: STRIPE_SECRET_KEY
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

    const { charge_id } = await req.json();
    if (!charge_id) return json({ error: 'charge_id required' }, 400);

    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: charge } = await admin.from('pos_charges')
      .select('id, poi_id, member_id, amount, status, stripe_payment_intent_id')
      .eq('id', charge_id).maybeSingle();
    if (!charge) return json({ error: 'not_found' }, 404);
    if (charge.status !== 'succeeded') return json({ error: 'not_refundable', message: `Charge is ${charge.status}` }, 400);

    // Venue owner or admin only.
    const [{ data: poi }, { data: role }] = await Promise.all([
      admin.from('pois').select('name, claimed_by').eq('id', charge.poi_id).maybeSingle(),
      admin.from('user_roles').select('role').eq('user_id', user.id).eq('role', 'admin').maybeSingle(),
    ]);
    if (poi?.claimed_by !== user.id && !role) return json({ error: 'not_your_venue' }, 403);

    const { data: msa } = await admin.from('merchant_stripe_accounts')
      .select('stripe_account_id').eq('poi_id', charge.poi_id).maybeSingle();
    if (!msa) return json({ error: 'not_onboarded' }, 400);

    const rf = new URLSearchParams();
    rf.set('payment_intent', charge.stripe_payment_intent_id);
    rf.set('refund_application_fee', 'true');
    const rr = await fetch('https://api.stripe.com/v1/refunds', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Stripe-Account': msa.stripe_account_id,
        'Idempotency-Key': `refund_${charge.id}`,
      },
      body: rf.toString(),
    });
    const refund = await rr.json();
    if (!rr.ok) return json({ error: refund?.error?.message || 'refund_failed' }, 400);

    await admin.from('pos_charges').update({ status: 'refunded' }).eq('id', charge.id);

    // Tell the member their money is coming back (best-effort).
    const push = Deno.env.get('PUSH_SECRET');
    if (push) {
      fetch(`${url}/functions/v1/send-push`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-push-secret': push },
        body: JSON.stringify({
          user_id: charge.member_id,
          title: `Refunded ฿${Number(charge.amount).toLocaleString()}`,
          body: `${poi?.name || 'Venue'} refunded your payment — back on your card in a few days.`,
        }),
      }).catch(() => {});
    }

    return json({ ok: true, refund_id: refund.id, amount: Number(charge.amount) });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
