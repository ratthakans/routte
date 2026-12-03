// Who operates the service. Routte starts as an individual (บุคคลธรรมดา, a sole proprietor with a Thai commercial
// registration), not a company. Everything is empty on purpose: the owner fills in their own details here and
// nothing personal belongs in code, tests or fixtures. While the required fields of the chosen kind are empty no
// operator text is shown anywhere (pages carry the brand "Routte" and the support email) and checkout stays off.
export type OperatorKind = 'individual' | 'company';
export const OPERATOR_KIND = 'individual' as OperatorKind;

export const OPERATOR = {
  /** Individual (sole proprietor): no company tax ID, no VAT line, receipts say "Receipt". */
  individual: {
    displayName: '',
    /** เลขทะเบียนพาณิชย์ — commercial registration number. */
    commercialRegNo: '',
    address: '',
    /** Optional: falls back to SUPPORT_EMAIL_DEFAULT. */
    supportEmail: '',
  },
  /** Registered company. */
  company: {
    legalName: '',
    taxId: '',
    address: '',
  },
  /** DBD "Registered" mark (DBD Registered / DBD Verified): shown in the footer only when the registration number is filled. */
  dbd: {
    registrationNo: '',
    /** Optional: URL of the mark image DBD issues, to show beside the number. */
    markImageUrl: '',
  },
};

/** Default support address (to be confirmed by the user). */
export const SUPPORT_EMAIL_DEFAULT = 'hello@routte.to';
export const SUPPORT_EMAIL = (OPERATOR_KIND === 'individual' && OPERATOR.individual.supportEmail.trim()) || SUPPORT_EMAIL_DEFAULT;

const filled = (...v: string[]) => v.every((x) => x.trim() !== '');

/** The fields the chosen kind needs before anything operator-related is shown or checkout can open. */
export const operatorFilled = (kind: OperatorKind = OPERATOR_KIND, data: Pick<typeof OPERATOR, 'individual' | 'company'> = OPERATOR) => {
  if (kind === 'individual') { const o = data.individual; return filled(o.displayName, o.commercialRegNo, o.address); }
  const c = data.company;
  return filled(c.legalName, c.taxId, c.address);
};

/** The name used in "Sold by …". */
export const operatorName = () => (OPERATOR_KIND === 'individual' ? OPERATOR.individual.displayName : OPERATOR.company.legalName);

/** One line for footers, legal pages and the wallet; '' until filled. */
export const operatorLine = (lang: 'th' | 'en', kind: OperatorKind = OPERATOR_KIND, data: Pick<typeof OPERATOR, 'individual' | 'company'> = OPERATOR): string => {
  if (!operatorFilled(kind, data)) return '';
  if (kind === 'individual') {
    const o = data.individual;
    return `${o.displayName} · ${lang === 'th' ? 'ทะเบียนพาณิชย์เลขที่' : 'Commercial registration no.'} ${o.commercialRegNo} · ${o.address}`;
  }
  const c = data.company;
  return `${c.legalName} · ${lang === 'th' ? 'เลขประจำตัวผู้เสียภาษี' : 'Tax ID'} ${c.taxId} · ${c.address}`;
};

/** Individuals aren't VAT-registered: no VAT line anywhere. */
export const showVat = () => OPERATOR_KIND === 'company';

/** What a receipt is called. An individual issues a receipt, never a tax invoice. Backend email templates must use the same words. */
export const RECEIPT_TITLE = { th: 'ใบเสร็จรับเงิน', en: 'Receipt' };
export const receiptTitle = () => `${RECEIPT_TITLE.th} / ${RECEIPT_TITLE.en}`;

export const dbdFilled = () => OPERATOR.dbd.registrationNo.trim() !== '';

/** Selling is off until the chosen kind's fields are filled. NEXT_PUBLIC_CHECKOUT=on lets a preview run Stripe test mode before that. */
export const checkoutOpen = () => operatorFilled() || process.env.NEXT_PUBLIC_CHECKOUT === 'on';

/** "Sold by …" for the Terms and Privacy Policy: the operator's details once filled, else the brand. */
export const sellerSentence = (lang: 'th' | 'en', kind: OperatorKind = OPERATOR_KIND, data: Pick<typeof OPERATOR, 'individual' | 'company'> = OPERATOR): string => {
  if (!operatorFilled(kind, data)) return 'Routte';
  if (kind === 'individual') {
    const o = data.individual;
    return lang === 'th'
      ? `${o.displayName} ผู้ประกอบพาณิชยกิจ (บุคคลธรรมดา) ทะเบียนพาณิชย์เลขที่ ${o.commercialRegNo} ที่อยู่ ${o.address}`
      : `${o.displayName}, a sole proprietor registered under commercial registration no. ${o.commercialRegNo}, ${o.address}`;
  }
  const c = data.company;
  return lang === 'th' ? `${c.legalName} เลขประจำตัวผู้เสียภาษี ${c.taxId} ที่อยู่ ${c.address}` : `${c.legalName}, tax ID ${c.taxId}, ${c.address}`;
};
