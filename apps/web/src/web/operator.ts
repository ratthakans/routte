// Who operates the service. Routte has no registered company yet, so this is empty and nothing about an operator is shown:
// pages carry the brand "Routte" and the support email. Fill all three fields when the company exists and the legal name,
// tax ID and address appear in the footers, legal pages and the pass pages' seller line, and checkout can open.
export const OPERATOR = {
  legalName: '',
  taxId: '',
  address: '',
};

/** Default support address (to be confirmed by the user). */
export const SUPPORT_EMAIL = 'hello@routte.to';

export const operatorFilled = () => Boolean(OPERATOR.legalName.trim() && OPERATOR.taxId.trim() && OPERATOR.address.trim());

/** Selling is off until the operator is filled in. NEXT_PUBLIC_CHECKOUT=on lets a preview run Stripe test mode before that. */
export const checkoutOpen = () => operatorFilled() || process.env.NEXT_PUBLIC_CHECKOUT === 'on';
