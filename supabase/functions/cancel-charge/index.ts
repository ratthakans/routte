// Merchant-side cancel of a still-pending charge: staff closed the scan sheet
// before the member approved, so the request must die server-side — otherwise
// the member could approve minutes later and be charged with the shop unaware.
// Conditional on 'pending' so it can never race a confirm-charge that already
// claimed the row (pending → charging). No Stripe call — no money has moved.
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

    const { charge_id } = await req.json();
    if (!charge_id) return json({ error: 'charge_id required' }, 400);

    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: charge } = await admin.from('pos_charges')
      .select('id, poi_id, status').eq('id', charge_id).maybeSingle();
    if (!charge) return json({ error: 'not_found' }, 404);

    // Caller must own the venue the charge belongs to.
    const { data: poi } = await admin.from('pois')
      .select('id').eq('id', charge.poi_id).eq('claimed_by', user.id).maybeSingle();
    if (!poi) return json({ error: 'not_your_venue' }, 403);

    // Conditional update — 0 rows means the member already confirmed/declined.
    const { data: cancelled } = await admin.from('pos_charges')
      .update({ status: 'declined', failure_reason: 'merchant_cancelled' })
      .eq('id', charge.id).eq('poi_id', charge.poi_id).eq('status', 'pending')
      // A charge that reached Stripe (PaymentIntent recorded, still processing)
      // can't be called off from the till: the card may already be charged.
      .is('stripe_payment_intent_id', null)
      .select('id').maybeSingle();
    if (!cancelled) {
      const { data: now } = await admin.from('pos_charges')
        .select('status, stripe_payment_intent_id').eq('id', charge.id).maybeSingle();
      if (now?.status === 'pending' || now?.status === 'charging') {
        return json({ error: 'processing', status: now.status, message: 'The payment is already with the card company — wait for the result.' }, 409);
      }
      return json({ error: 'not_pending', status: now?.status ?? charge.status, message: `Already ${now?.status ?? charge.status}` }, 409);
    }

    return json({ ok: true });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
