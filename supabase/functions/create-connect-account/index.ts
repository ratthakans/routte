// Merchant opts into scan-to-pay payouts: creates their Stripe Connect
// Express account (Stripe handles KYC + bank details, under Stripe's
// licenses — Routte never holds those documents) and returns the hosted
// onboarding link. action:'status' re-syncs charges/payouts_enabled from
// Stripe so the merchant app can poll after onboarding returns.
// Config: STRIPE_SECRET_KEY
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const PARTNER_URL = 'https://partner.routte.to';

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

    const { poi_id, action } = await req.json();
    if (!poi_id) return json({ error: 'poi_id required' }, 400);

    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: poi } = await admin.from('pois')
      .select('id, name, claimed_by').eq('id', poi_id).maybeSingle();
    if (!poi || poi.claimed_by !== user.id) return json({ error: 'not_your_venue' }, 403);

    const stripe = (path: string, form?: URLSearchParams, method = 'POST') =>
      fetch(`https://api.stripe.com/v1${path}`, {
        method,
        headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form?.toString(),
      });

    // Find or create the venue's Express account.
    const { data: msa } = await admin.from('merchant_stripe_accounts')
      .select('stripe_account_id, charges_enabled, payouts_enabled').eq('poi_id', poi_id).maybeSingle();
    let accountId = msa?.stripe_account_id as string | null;

    if (!accountId) {
      const af = new URLSearchParams();
      af.set('country', 'TH');
      if (user.email) af.set('email', user.email);
      af.set('business_profile[name]', poi.name);
      af.set('metadata[poi_id]', poi_id);
      af.set('metadata[owner_user_id]', user.id);
      // Thailand platforms cannot be loss-liable (Stripe risk control), so
      // type=express/custom are both rejected. The only valid shape is a
      // controller account where the CONNECTED account bears losses:
      //   losses=stripe · fees=application (we still take our cut) ·
      //   requirement_collection=stripe (Stripe hosts KYC) · dashboard=none
      //   (merchant sees everything in the Routte app, not a Stripe dashboard).
      af.set('controller[losses][payments]', 'stripe');
      af.set('controller[fees][payer]', 'application');
      af.set('controller[requirement_collection]', 'stripe');
      af.set('controller[stripe_dashboard][type]', 'none');
      af.set('capabilities[card_payments][requested]', 'true');
      af.set('capabilities[transfers][requested]', 'true');
      const ar = await stripe('/accounts', af);
      const acct = await ar.json();
      if (!ar.ok) return json({ error: acct?.error?.message || 'stripe_error' }, 400);
      accountId = acct.id;
      await admin.from('merchant_stripe_accounts').upsert({
        poi_id, stripe_account_id: accountId, charges_enabled: false, payouts_enabled: false,
      });
    }

    if (action === 'status') {
      const sr = await stripe(`/accounts/${accountId}`, undefined, 'GET');
      const acct = await sr.json();
      if (!sr.ok) return json({ error: acct?.error?.message || 'stripe_error' }, 400);
      const charges_enabled = !!acct.charges_enabled;
      const payouts_enabled = !!acct.payouts_enabled;
      await admin.from('merchant_stripe_accounts')
        .update({ charges_enabled, payouts_enabled, updated_at: new Date().toISOString() })
        .eq('poi_id', poi_id);
      return json({ ok: true, charges_enabled, payouts_enabled, details_submitted: !!acct.details_submitted });
    }

    // Hosted onboarding link (expires quickly; mint fresh each tap).
    const lf = new URLSearchParams();
    lf.set('account', accountId!);
    // The merchant app is a HashRouter: the route and its query live after
    // `#`, or Stripe's return lands on the root and the ?connect= is lost.
    lf.set('refresh_url', `${PARTNER_URL}/#/more?connect=retry`);
    lf.set('return_url', `${PARTNER_URL}/#/more?connect=ok`);
    lf.set('type', 'account_onboarding');
    const lr = await stripe('/account_links', lf);
    const link = await lr.json();
    if (!lr.ok) return json({ error: link?.error?.message || 'stripe_error' }, 400);

    return json({ ok: true, url: link.url });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
