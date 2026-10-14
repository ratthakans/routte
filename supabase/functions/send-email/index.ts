// Transactional email (admin-triggered). Uses Resend if RESEND_API_KEY is set,
// otherwise no-ops gracefully so the app works before email is wired.
// Only admins may call it (verified via the caller's JWT).
// Escaping anything user-written inside `html` is the CALLER's job; this only
// caps sizes so an admin page bug can't send a megabyte to a hundred people.
// Config: RESEND_API_KEY, RESEND_FROM (default "Routte <onboarding@resend.dev>")
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { isAdmin } from '../_shared/auth.ts';

const EMAIL = /^[^@\s<>,;]+@[^@\s<>,;]+\.[^@\s<>,;]+$/;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return json({ error: 'Unauthorized' }, 401);

    const url = Deno.env.get('SUPABASE_URL')!;
    const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: 'Unauthorized' }, 401);

    // Admin-only gate. has_role() checks _user_id against auth.uid(), which the
    // service-role client doesn't have — it answered false for every admin.
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    if (!(await isAdmin(admin, user.id))) return json({ error: 'forbidden' }, 403);

    const { to, subject, html } = await req.json();
    if (!to || !subject || !html) return json({ error: 'missing_fields' }, 400);
    // One address or up to 20; a subject line; an HTML body up to 100 KB.
    const recipients = (Array.isArray(to) ? to : [to]).map((x) => String(x).trim());
    if (recipients.length === 0 || recipients.length > 20 || !recipients.every((x) => x.length <= 254 && EMAIL.test(x))) {
      return json({ error: 'bad_recipient' }, 400);
    }
    if (typeof subject !== 'string' || subject.length > 200 || /[\r\n]/.test(subject)) return json({ error: 'bad_subject' }, 400);
    if (typeof html !== 'string' || html.length > 100_000) return json({ error: 'body_too_large' }, 400);

    const key = Deno.env.get('RESEND_API_KEY');
    if (!key) return json({ sent: false, reason: 'not_configured' });

    const from = Deno.env.get('RESEND_FROM') || 'Routte <onboarding@resend.dev>';
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: recipients, subject, html }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error('send-email: resend refused', res.status, body?.message);
      return json({ sent: false, error: 'resend_error' }, 400);
    }
    return json({ sent: true, id: body?.id });
  } catch (e) {
    console.error('send-email failed', String((e as Error)?.message ?? e).slice(0, 300));
    return json({ error: 'server_error' }, 500);
  }
});
