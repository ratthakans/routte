// Transactional email (admin-triggered). Uses Resend if RESEND_API_KEY is set,
// otherwise no-ops gracefully so the app works before email is wired.
// Only admins may call it (verified via the caller's JWT).
// Config: RESEND_API_KEY, RESEND_FROM (default "Routte <onboarding@resend.dev>")
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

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

    // Admin-only gate.
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: isAdmin } = await admin.rpc('has_role', { _user_id: user.id, _role: 'admin' });
    if (isAdmin !== true) return json({ error: 'forbidden' }, 403);

    const { to, subject, html } = await req.json();
    if (!to || !subject || !html) return json({ error: 'missing_fields' }, 400);

    const key = Deno.env.get('RESEND_API_KEY');
    if (!key) return json({ sent: false, reason: 'not_configured' });

    const from = Deno.env.get('RESEND_FROM') || 'Routte <onboarding@resend.dev>';
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to, subject, html }),
    });
    const body = await res.json();
    if (!res.ok) return json({ sent: false, error: body?.message || 'resend_error' }, 400);
    return json({ sent: true, id: body?.id });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
