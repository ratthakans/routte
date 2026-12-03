// Who operates the service. Routte starts as an individual (บุคคลธรรมดา, a sole proprietor with a Thai commercial
// registration), not a company. The repository is public, so no value is ever written here or anywhere in git: each
// one comes from a NEXT_PUBLIC_OPERATOR_* environment variable, set on the host (or in the ignored .env.local).
// They are read at build time and printed on the site. While the required ones of the chosen kind are missing no
// operator text is shown anywhere (pages carry the brand "Routte" and the support email) and checkout stays off.
export type OperatorKind = 'individual' | 'company';
export const OPERATOR_KIND: OperatorKind = process.env.NEXT_PUBLIC_OPERATOR_KIND === 'company' ? 'company' : 'individual';

const env = (v: string | undefined) => v?.trim() ?? '';

// Each variable is spelled out because Next.js only inlines literal `process.env.NEXT_PUBLIC_X` references.
export const OPERATOR = {
  /** Individual (sole proprietor): no company tax ID, no VAT line, receipts say "Receipt". */
  individual: {
    displayName: env(process.env.NEXT_PUBLIC_OPERATOR_NAME),
    /** เลขทะเบียนพาณิชย์ — commercial registration number. */
    commercialRegNo: env(process.env.NEXT_PUBLIC_OPERATOR_COMMERCIAL_REG_NO),
    address: env(process.env.NEXT_PUBLIC_OPERATOR_ADDRESS),
    /** Optional: falls back to SUPPORT_EMAIL_DEFAULT. */
    supportEmail: env(process.env.NEXT_PUBLIC_OPERATOR_SUPPORT_EMAIL),
  },
  /** Registered company. */
  company: {
    legalName: env(process.env.NEXT_PUBLIC_OPERATOR_NAME),
    taxId: env(process.env.NEXT_PUBLIC_OPERATOR_TAX_ID),
    address: env(process.env.NEXT_PUBLIC_OPERATOR_ADDRESS),
  },
  /** DBD "Registered" mark (DBD Registered / DBD Verified): shown in the footer only when the registration number is set. */
  dbd: {
    registrationNo: env(process.env.NEXT_PUBLIC_OPERATOR_DBD_NO),
    /** Optional: URL of the mark image DBD issues, to show beside the number. */
    markImageUrl: env(process.env.NEXT_PUBLIC_OPERATOR_DBD_MARK_URL),
  },
};

/** Default support address (to be confirmed by the user). */
export const SUPPORT_EMAIL_DEFAULT = 'hello@routte.to';
export const SUPPORT_EMAIL = (OPERATOR_KIND === 'individual' && OPERATOR.individual.supportEmail) || SUPPORT_EMAIL_DEFAULT;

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

/** Selling is off until the chosen kind's variables are set. NEXT_PUBLIC_CHECKOUT=on lets a preview run Stripe test mode before that. */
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
