// One Resend integration for every function that sends mail.
export async function sendEmail(to: string | string[], subject: string, html: string): Promise<{ sent: boolean; id?: string; error?: string }> {
  const key = Deno.env.get('RESEND_API_KEY');
  if (!key) return { sent: false, error: 'not_configured' };
  const from = Deno.env.get('RESEND_FROM') || 'Routte <onboarding@resend.dev>';
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: Array.isArray(to) ? to : [to], subject, html }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) return { sent: false, error: String(body?.message ?? res.status) };
  return { sent: true, id: body?.id };
}
