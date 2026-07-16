// Create a Stripe Checkout Session for a paid event ticket (member side).
// One-time payment (mode=payment) with a dynamic THB amount from events.price.
// The webhook (metadata.kind='event_ticket') seats the member on success.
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

    const { event_id } = await req.json();
    if (!event_id) return json({ error: 'event_required' }, 400);

    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: ev } = await admin
      .from('events')
      .select('id,title,price,capacity,status')
      .eq('id', event_id).maybeSingle();
    if (!ev || ev.status !== 'published') return json({ error: 'event_not_found' }, 404);
    if (!ev.price || ev.price <= 0) return json({ error: 'event_is_free' }, 400);

    // Badge eligibility is enforced by rsvp_event (called first by the client);
    // here we guard already-going + capacity before taking payment.
    const { data: mine } = await admin.from('event_rsvps')
      .select('status').eq('event_id', event_id).eq('user_id', user.id).maybeSingle();
    if (mine?.status === 'going') return json({ error: 'already_going' }, 409);

    if (ev.capacity != null) {
      const { count } = await admin.from('event_rsvps')
        .select('*', { count: 'exact', head: true })
        .eq('event_id', event_id).eq('status', 'going');
      if ((count ?? 0) >= ev.capacity) return json({ error: 'full' }, 409);
    }

    const form = new URLSearchParams();
    form.set('mode', 'payment');
    form.set('line_items[0][quantity]', '1');
    form.set('line_items[0][price_data][currency]', 'thb');
    form.set('line_items[0][price_data][unit_amount]', String(Math.round(Number(ev.price) * 100)));
    form.set('line_items[0][price_data][product_data][name]', `Ticket · ${ev.title}`);
    form.set('success_url', `${APP_URL}/pay-return?status=ok`);
    form.set('cancel_url', `${APP_URL}/pay-return?status=cancel`);
    form.set('client_reference_id', user.id);
    form.set('customer_email', user.email ?? '');
    form.set('metadata[kind]', 'event_ticket');
    form.set('metadata[user_id]', user.id);
    form.set('metadata[event_id]', event_id);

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
