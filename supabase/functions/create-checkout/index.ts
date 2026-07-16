// Create a Stripe Checkout Session for a Routte subscription tier.
// Requires the caller's Supabase session (to bind the purchase to the user).
// Config (Supabase function secrets):
//   STRIPE_SECRET_KEY, STRIPE_PRICE_NOMAD, STRIPE_PRICE_VIP
// If not configured, returns { configured: false } so the app shows a
// graceful "payments coming soon" state.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const APP_URL = 'https://routte.to';
const TRIP_PASS_DAYS = '14';
// price id per (tier, plan)
const PRICE: Record<string, string | undefined> = {
  'nomad:monthly': Deno.env.get('STRIPE_PRICE_NOMAD'),
  'vip:monthly': Deno.env.get('STRIPE_PRICE_VIP'),
  'nomad:annual': Deno.env.get('STRIPE_PRICE_NOMAD_ANNUAL'),
  'vip:annual': Deno.env.get('STRIPE_PRICE_VIP_ANNUAL'),
  'trip': Deno.env.get('STRIPE_PRICE_TRIP'),
};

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

    const { tier, plan = 'monthly' } = await req.json();
    const isTrip = plan === 'trip';
    if (!isTrip && tier !== 'nomad' && tier !== 'vip') return json({ error: 'bad_tier' }, 400);
    if (!['monthly', 'annual', 'trip'].includes(plan)) return json({ error: 'bad_plan' }, 400);

    // Trip Pass is a one-time payment granting Routter (nomad) perks for a window.
    const effTier = isTrip ? 'nomad' : tier;
    const price = isTrip ? PRICE['trip'] : PRICE[`${tier}:${plan}`];
    if (!price) return json({ configured: false });

    // Create the Checkout Session via the Stripe REST API (form-encoded).
    const form = new URLSearchParams();
    form.set('mode', isTrip ? 'payment' : 'subscription');
    form.set('line_items[0][price]', price);
    form.set('line_items[0][quantity]', '1');
    form.set('success_url', `${APP_URL}/pay-return?status=ok`);
    form.set('cancel_url', `${APP_URL}/pay-return?status=cancel`);
    form.set('client_reference_id', user.id);
    form.set('customer_email', user.email ?? '');
    form.set('metadata[user_id]', user.id);
    form.set('metadata[tier]', effTier);
    if (isTrip) {
      form.set('metadata[pass_days]', TRIP_PASS_DAYS);
      form.set('payment_intent_data[metadata][user_id]', user.id);
      form.set('payment_intent_data[metadata][tier]', effTier);
      form.set('payment_intent_data[metadata][pass_days]', TRIP_PASS_DAYS);
    } else {
      form.set('subscription_data[metadata][user_id]', user.id);
      form.set('subscription_data[metadata][tier]', effTier);
    }

    const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });
    const session = await res.json();
    if (!res.ok) return json({ configured: true, error: session?.error?.message || 'stripe_error' }, 400);

    return json({ configured: true, url: session.url });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
