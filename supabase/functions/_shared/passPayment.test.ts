// Run: npx deno@2.5.6 test --no-lock supabase/functions/_shared/passPayment.test.ts
import { PASS_PAYMENT_METHODS, passAction } from './passPayment.ts';

const eq = (got: unknown, want: unknown, msg: string) => { if (got !== want) throw new Error(`${msg}: expected ${want}, got ${got}`); };

Deno.test('cards and PromptPay are offered', () => eq(PASS_PAYMENT_METHODS.join(','), 'card,promptpay', 'methods'));

Deno.test('a card pays as soon as the session completes paid', () => {
  eq(passAction('checkout.session.completed', 'paid', 'pending'), 'pay', 'card');
});

Deno.test('PromptPay: completing unpaid only waits; the money arriving pays', () => {
  eq(passAction('checkout.session.completed', 'unpaid', 'pending'), 'wait', 'unpaid completion');
  eq(passAction('checkout.session.async_payment_succeeded', 'paid', 'pending'), 'pay', 'async success');
});

Deno.test('PromptPay failure or an abandoned session expires only a pending order', () => {
  eq(passAction('checkout.session.async_payment_failed', 'unpaid', 'pending'), 'expire', 'async failure');
  eq(passAction('checkout.session.expired', 'unpaid', 'pending'), 'expire', 'expired');
  eq(passAction('checkout.session.async_payment_failed', 'unpaid', 'paid'), 'ignore', 'never undoes a paid order');
});

Deno.test('money that arrives after housekeeping expired the order still pays', () => {
  eq(passAction('checkout.session.async_payment_succeeded', 'paid', 'expired'), 'pay', 'late money');
});

Deno.test('repeats and settled orders are left alone', () => {
  for (const s of ['paid', 'refunded', 'cancelled']) eq(passAction('checkout.session.async_payment_succeeded', 'paid', s), 'ignore', s);
  eq(passAction('payment_intent.succeeded', 'paid', 'pending'), 'ignore', 'not a checkout event');
});
