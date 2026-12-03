// Buy a Route Pass as a guest (no account): creates a pending order and a
// Stripe Checkout session, returns its URL. stripe-webhook marks the order
// paid and emails the wallet link. Attribution comes from ?ref= (hotel,
// creator or OTA partner); the commission is snapshotted on the order.
//
// POST { slug, email, name?, locale?, ref? } → { url }
// Refuses with {code: 'sales_closed'} unless the admin has opened sales (pass_settings 'sales_open').
// Config: STRIPE_SECRET_KEY, PASS_TOKEN_KEY, SITE_URL (default https://routte.to)
import { createClient } from 'npm:@supabase/supabase-js@2';
import { fail, json, preflight } from '../_shared/http.ts';
import { checkRateLimit } from '../_shared/rate-limit.ts';
import { createCheckout, paymentsConfigured } from '../_shared/payments.ts';
import { newToken, sealToken, sha256Hex } from '../_shared/passToken.ts';
import { salesOpen } from '../_shared/salesGate.ts';
import { PASS_PAYMENT_METHODS } from '../_shared/passPayment.ts';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return fail('method_not_allowed', 405);
  try {
    if (!paymentsConfigured()) return fail('payments_not_configured', 503);
    const rl = await checkRateLimit(req, { name: 'pass-checkout', ipMax: 10, windowSec: 60 });
    if (!rl.ok && rl.response) return rl.response;

    const body = await req.json().catch(() => ({}));
    const slug = String(body.slug ?? '').trim();
    const email = String(body.email ?? '').trim().toLowerCase();
    const name = body.name ? String(body.name).trim().slice(0, 80) : null;
    const locale: 'th' | 'en' = body.locale === 'th' ? 'th' : 'en';
    const ref = body.ref ? String(body.ref).trim().toLowerCase().slice(0, 40) : null;
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    // Nothing is sold, and no order is written, until sales are opened in the admin.
    if (!(await salesOpen(admin))) return fail('sales_closed', 403);
    if (!slug) return fail('missing_slug');
    if (!EMAIL.test(email) || email.length > 200) return fail('bad_email');

    const { data: route } = await admin.from('pass_routes')
      .select('id, slug, title_th, title_en, price_satang, status').eq('slug', slug).maybeSingle();
    if (!route || route.status !== 'live') return fail('route_not_available', 404);

    let partnerId: string | null = null;
    let commissionBp = 0;
    if (ref) {
      const { data: p } = await admin.from('partners').select('id, commission_bp, active').eq('ref_code', ref).maybeSingle();
      if (p?.active) { partnerId = p.id; commissionBp = p.commission_bp; }
    }
    const amount = Number(route.price_satang);
    const commission = Math.round((amount * commissionBp) / 10_000);

    const token = newToken();
    const { data: order, error } = await admin.from('pass_orders').insert({
      route_id: route.id, buyer_email: email, buyer_name: name, locale,
      amount_satang: amount, partner_id: partnerId, ref_code: partnerId ? ref : null,
      partner_commission_bp: commissionBp, partner_commission_satang: commission,
      access_token_hash: await sha256Hex(token), access_token_enc: await sealToken(token),
    }).select('id').single();
    if (error || !order) {
      console.error('pass-checkout: order insert failed', error?.message);
      return fail('server_error', 500);
    }

    const site = (Deno.env.get('SITE_URL') || 'https://routte.to').replace(/\/$/, '');
    const session = await createCheckout({
      orderId: order.id,
      amountSatang: amount,
      productName: locale === 'th' ? route.title_th : route.title_en,
      email, locale,
      // The buyer's own browser lands on their wallet; the email carries the same link.
      successUrl: `${site}/pass/w/${token}?paid=1`,
      cancelUrl: `${site}/pass/${route.slug}${ref ? `?ref=${encodeURIComponent(ref)}` : ''}`,
      metadata: { kind: 'pass_order', order_id: order.id },
      paymentMethods: PASS_PAYMENT_METHODS,       // PromptPay settles later: see stripe-webhook
    });
    await admin.from('pass_orders').update({ stripe_session_id: session.id }).eq('id', order.id);
    return json({ url: session.url });
  } catch (e) {
    console.error('pass-checkout failed', String((e as Error)?.message ?? e).slice(0, 300));
    return fail('server_error', 500);
  }
});
