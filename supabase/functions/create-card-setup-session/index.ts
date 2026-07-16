// Save a card on file for scan-to-pay: creates (or reuses) the member's
// Stripe Customer and opens a Checkout Session in *setup* mode — no money
// moves here. The stripe-webhook `card_setup` branch stores the resulting
// payment method + last4 back onto profiles when Stripe confirms.
// Config: STRIPE_SECRET_KEY
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const APP_URL = 'https://routte.to';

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

    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const stripe = (path: string, form: URLSearchParams) =>
      fetch(`https://api.stripe.com/v1${path}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
      });

    // Reuse the member's customer if they have one; create it once otherwise.
    const { data: prof } = await admin.from('profiles')
      .select('stripe_customer_id').eq('user_id', user.id).maybeSingle();
    let customerId = prof?.stripe_customer_id as string | null;
    if (!customerId) {
      const cf = new URLSearchParams();
      if (user.email) cf.set('email', user.email);
      cf.set('metadata[user_id]', user.id);
      const cr = await stripe('/customers', cf);
      const cust = await cr.json();
      if (!cr.ok) return json({ error: cust?.error?.message || 'stripe_error' }, 400);
      customerId = cust.id;
      await admin.from('profiles').upsert({ user_id: user.id, stripe_customer_id: customerId }, { onConflict: 'user_id' });
    }

    const form = new URLSearchParams();
    form.set('mode', 'setup');
    // TH accounts require an explicit currency on setup-mode sessions.
    form.set('currency', 'thb');
    form.set('customer', customerId!);
    form.set('success_url', `${APP_URL}/pay-return?status=ok`);
    form.set('cancel_url', `${APP_URL}/pay-return?status=cancel`);
    form.set('metadata[kind]', 'card_setup');
    form.set('metadata[user_id]', user.id);
    const res = await stripe('/checkout/sessions', form);
    const session = await res.json();
    if (!res.ok) return json({ error: session?.error?.message || 'stripe_error' }, 400);

    return json({ configured: true, url: session.url });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
