// Undo a scan-to-pay charge: full refund of a PLATFORM charge (confirm-charge
// bills the member's card straight into the ØRIONS balance — no connected
// account, no application_fee), so the refund is issued on the platform too.
// The member is made completely whole; the venue's tracked net for this charge
// is zeroed when the row flips to 'refunded' (payout-merchants only sweeps
// status='succeeded').
// Caller: the venue owner (their JWT) or an admin.
// Config: STRIPE_SECRET_KEY
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { isAdmin } from '../_shared/auth.ts';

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
      .select('id, poi_id, member_id, amount, status, stripe_payment_intent_id, payout_id')
      .eq('id', charge_id).maybeSingle();
    if (!charge) return json({ error: 'not_found' }, 404);
    // 'refunding' = an earlier attempt claimed it and didn't finish; retrying is
    // safe because the Stripe refund is idempotency-keyed on the charge.
    if (charge.status !== 'succeeded' && charge.status !== 'refunding') return json({ error: 'not_refundable', message: `Charge is ${charge.status}` }, 400);

    // Settled charges cannot be refunded from here. payout-merchants stamps
    // payout_id but deliberately leaves status 'succeeded', so without this
    // guard a charge already transferred to the venue stays refundable: the
    // member would be repaid out of the ØRIONS balance while the venue keeps
    // its net, and nothing claws it back. Losing the full gross per incident.
    // Reversing the transfer as well is the eventual fix; until then these go
    // to a human.
    if (charge.payout_id) {
      return json({
        error: 'already_settled',
        message: 'This charge has already been paid out to the venue. Contact support to arrange the refund.',
      }, 409);
    }

    // Venue owner or admin only.
    const [{ data: poi }, admin_] = await Promise.all([
      admin.from('pois').select('name, claimed_by').eq('id', charge.poi_id).maybeSingle(),
      isAdmin(admin, user.id),
    ]);
    if (poi?.claimed_by !== user.id && !admin_) return json({ error: 'not_your_venue' }, 403);

    // Claim the charge before touching Stripe. Payouts only pick 'succeeded'
    // rows with no payout_id, so once this is 'refunding' the nightly payout
    // can't transfer it to the venue while the member is being repaid — and a
    // second refund tap finds nothing to claim.
    const { data: claimed } = await admin.from('pos_charges').update({ status: 'refunding' })
      .eq('id', charge.id).in('status', ['succeeded', 'refunding']).is('payout_id', null).select('id').maybeSingle();
    if (!claimed) return json({ error: 'not_refundable', message: 'This charge is being settled or was already refunded.' }, 409);

    // Platform charge → platform refund. No Stripe-Account header (the
    // PaymentIntent lives on the ØRIONS account) and no refund_application_fee
    // (there is none on a platform charge). A venue without Stripe Connect can
    // still refund — onboarding is only needed to RECEIVE settlement.
    const rf = new URLSearchParams();
    rf.set('payment_intent', charge.stripe_payment_intent_id);
    const rr = await fetch('https://api.stripe.com/v1/refunds', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Idempotency-Key': `refund_${charge.id}`,
      },
      body: rf.toString(),
    });
    const refund = await rr.json().catch(() => ({}));
    if (!rr.ok) {
      await admin.from('pos_charges').update({ status: 'succeeded' }).eq('id', charge.id).eq('status', 'refunding');
      console.error('refund-pos-charge: stripe refused', charge.id, refund?.error?.message);
      return json({ error: 'refund_failed', message: 'The refund did not go through — try again or contact support.' }, 400);
    }

    const { error: upErr } = await admin.from('pos_charges').update({ status: 'refunded' }).eq('id', charge.id);
    if (upErr) console.error('refund recorded at Stripe but not here', charge.id, upErr.message);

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
    console.error('refund-pos-charge failed', String((e as Error)?.message ?? e).slice(0, 300));
    return json({ error: 'server_error', message: 'Something went wrong — try again.' }, 500);
  }
});
