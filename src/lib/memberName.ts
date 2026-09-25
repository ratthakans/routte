// One answer to "what do we call this member", used by Passport, the QR sheet
// and the account page. A signup trigger pre-fills display_name with the email
// local-part, so a name that still equals it counts as not chosen — the three
// screens used to show "ใส่ชื่อของคุณ", "webtest+9267" and the email prefix for
// the same person.
export function chosenName(displayName: string | null | undefined, email: string | null | undefined): string | null {
  const dn = (displayName ?? '').trim();
  const prefix = (email ?? '').split('@')[0];
  return dn && dn !== prefix ? dn : null;
}
