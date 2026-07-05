// Create a Stripe Checkout Session for a POI promotion package (partner side).
// Caller must own the POI (pois.claimed_by = auth user). Subscription mode.
// Config: STRIPE_SECRET_KEY, STRIPE_PRICE_POI_PRO, STRIPE_PRICE_POI_PREMIUM
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const MERCHANT_URL = 'https://partner.routte.to';
const PRICE: Record<string, string | undefined> = {
  pro: Deno.env.get('STRIPE_PRICE_POI_PRO'),
  premium: Deno.env.get('STRIPE_PRICE_POI_PREMIUM'),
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

    const { poi_id, tier } = await req.json();
    if (tier !== 'pro' && tier !== 'premium') return json({ error: 'bad_tier' }, 400);
    if (!poi_id) return json({ error: 'poi_required' }, 400);
    const price = PRICE[tier];
    if (!price) return json({ configured: false });

    // Ownership check via service role.
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: poi } = await admin.from('pois').select('id,name,claimed_by').eq('id', poi_id).maybeSingle();
    if (!poi) return json({ error: 'poi_not_found' }, 404);
    if (poi.claimed_by !== user.id) return json({ error: 'not_your_poi' }, 403);

    const form = new URLSearchParams();
    form.set('mode', 'subscription');
    form.set('line_items[0][price]', price);
    form.set('line_items[0][quantity]', '1');
    form.set('success_url', `${MERCHANT_URL}/#/?boosted=1`);
    form.set('cancel_url', `${MERCHANT_URL}/#/`);
    form.set('client_reference_id', user.id);
    form.set('customer_email', user.email ?? '');
    form.set('metadata[kind]', 'poi_package');
    form.set('metadata[user_id]', user.id);
    form.set('metadata[poi_id]', poi_id);
    form.set('metadata[tier]', tier);
    form.set('subscription_data[metadata][kind]', 'poi_package');
    form.set('subscription_data[metadata][user_id]', user.id);
    form.set('subscription_data[metadata][poi_id]', poi_id);
    form.set('subscription_data[metadata][tier]', tier);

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
