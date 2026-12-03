// What a Stripe Checkout event means for a Route Pass order. Cards settle inside
// checkout.session.completed; PromptPay completes the session first (payment_status
// 'unpaid') and reports the money later in async_payment_succeeded / _failed.
// An order becomes paid, and the wallet email goes out, only when the money is in.

/** Payment methods offered on the pass checkout (THB). */
export const PASS_PAYMENT_METHODS = ['card', 'promptpay'];

export type PassAction = 'pay' | 'expire' | 'wait' | 'ignore';

export function passAction(eventType: string, paymentStatus: string | null | undefined, orderStatus: string): PassAction {
  const paid = eventType === 'checkout.session.async_payment_succeeded'
    || (eventType === 'checkout.session.completed' && ['paid', 'no_payment_required'].includes(String(paymentStatus)));
  // 'expired' too: housekeeping expires unpaid orders after two hours, and money that arrives later still buys the pass.
  if (paid) return orderStatus === 'pending' || orderStatus === 'expired' ? 'pay' : 'ignore';
  if (eventType === 'checkout.session.async_payment_failed' || eventType === 'checkout.session.expired') {
    return orderStatus === 'pending' ? 'expire' : 'ignore';
  }
  if (eventType === 'checkout.session.completed') return 'wait';
  return 'ignore';
}
