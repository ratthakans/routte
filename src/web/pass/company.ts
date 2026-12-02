// Who sells the pass — shown before payment (docs/ui-rules.md, "Money and trust").
// TODO(PM): the user hasn't given the real values yet. Replace the three placeholders below;
// anything still starting with "TODO" is visibly a placeholder on the page and is not linked.
export const COMPANY = {
  name: 'TODO company name',
  country: 'Thailand',
  taxId: 'TODO tax ID',
  supportEmail: 'TODO-support@routte.to',
};

export const isTodo = (v: string) => v.startsWith('TODO');
