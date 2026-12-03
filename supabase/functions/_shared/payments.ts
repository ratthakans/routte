// The only place new code talks to the payment provider. Stripe today; an
// Omise swap later replaces this file, not its callers. Amounts are satang.
const API = 'https://api.stripe.com/v1';

function form(obj: Record<string, unknown>, prefix = '', out = new URLSearchParams()): URLSearchParams {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') form(v as Record<string, unknown>, key, out);
    else out.append(key, String(v));
  }
  return out;
}

async function call(path: string, body: Record<string, unknown>, idempotencyKey?: string) {
  const key = Deno.env.get('STRIPE_SECRET_KEY');
  if (!key) throw new Error('payments_not_configured');
  const res = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    },
    body: form(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`stripe_${res.status}: ${String(data?.error?.message ?? '').slice(0, 160)}`);
  return data;
}

export const paymentsConfigured = () => !!Deno.env.get('STRIPE_SECRET_KEY');

/** Hosted checkout for a one-off payment (guest, no account). */
export async function createCheckout(opts: {
  orderId: string; amountSatang: number; currency?: string; productName: string;
  email: string; locale: 'th' | 'en'; successUrl: string; cancelUrl: string;
  metadata: Record<string, string>;
  /** e.g. ['card', 'promptpay'] (PromptPay needs THB). Omitted: whatever the Stripe account shows by default. */
  paymentMethods?: string[];
}): Promise<{ id: string; url: string }> {
  const s = await call('/checkout/sessions', {
    mode: 'payment',
    customer_email: opts.email,
    locale: opts.locale,
    client_reference_id: opts.orderId,
    success_url: opts.successUrl,
    cancel_url: opts.cancelUrl,
    expires_at: Math.floor(Date.now() / 1000) + 60 * 60,
    payment_method_types: opts.paymentMethods ? Object.fromEntries(opts.paymentMethods.map((m, i) => [i, m])) : undefined,
    line_items: { 0: { quantity: 1, price_data: { currency: opts.currency ?? 'thb', unit_amount: opts.amountSatang, product_data: { name: opts.productName } } } },
    metadata: opts.metadata,
    payment_intent_data: { metadata: opts.metadata },
  }, `pass-checkout-${opts.orderId}`);
  return { id: s.id, url: s.url };
}

/** Full or partial refund of a payment intent. */
export async function refund(paymentIntentId: string, amountSatang?: number, idempotencyKey?: string) {
  return await call('/refunds', { payment_intent: paymentIntentId, amount: amountSatang }, idempotencyKey);
}
