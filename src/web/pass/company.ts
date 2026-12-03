// Who sells the pass — shown before payment (docs/ui-rules.md, "Money and trust").
// The repository is public, so the real values are never written here: they come from VITE_OPERATOR_* variables set
// on the host (or in the ignored .env.local) and are read at build time. Anything unset stays a "TODO" placeholder,
// visibly so on the page, and is not linked.
const env = (v: string | undefined, placeholder: string) => v?.trim() || placeholder;

export const COMPANY = {
  name: env(import.meta.env.VITE_OPERATOR_NAME, 'TODO company name'),
  country: 'Thailand',
  taxId: env(import.meta.env.VITE_OPERATOR_TAX_ID, 'TODO tax ID'),
  supportEmail: env(import.meta.env.VITE_OPERATOR_SUPPORT_EMAIL, 'TODO-support@routte.to'),
};

export const isTodo = (v: string) => v.startsWith('TODO');
