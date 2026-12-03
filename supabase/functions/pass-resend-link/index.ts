// Emails every live Route Pass link for an address (or for one order, when support asks).
// Called ONLY by the database (pass_resend_link / admin_pass_resend_link) with the shared
// push secret, after the rate limit; nobody calls it from a browser. It answers the same way
// whether or not it found anything.
//   POST { email } | { order_id }   header x-push-secret
import { createClient } from 'npm:@supabase/supabase-js@2';
import { hasSecret } from '../_shared/auth.ts';
import { sendEmail } from '../_shared/email.ts';
import { openToken } from '../_shared/passToken.ts';
import { passLinks, resendEmailHtml, type LivePass } from '../_shared/passEmail.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  if (!hasSecret(req, 'x-push-secret', 'PUSH_SECRET')) return new Response('forbidden', { status: 403 });
  try {
    const body = await req.json().catch(() => ({}));
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    let q = admin.from('pass_orders')
      .select('id, buyer_email, locale, expires_at, access_token_enc, pass_routes(title_th, title_en)')
      .eq('status', 'paid').not('access_token_enc', 'is', null).order('created_at', { ascending: false }).limit(10);
    if (body.order_id) q = q.eq('id', String(body.order_id));
    else if (body.email) q = q.ilike('buyer_email', String(body.email).trim().toLowerCase().replace(/[%_\\]/g, '\\$&'));
    else return new Response('ok', { status: 200 });
    const { data, error } = await q;
    if (error) { console.error('pass-resend-link lookup failed', error.message); return new Response('ok', { status: 200 }); }

    const now = Date.now();
    const rows = (data ?? []).filter((o: any) => !o.expires_at || new Date(o.expires_at).getTime() > now);
    if (!rows.length) return new Response('ok', { status: 200 });

    const site = Deno.env.get('SITE_URL') || 'https://routte.to';
    const passes: LivePass[] = [];
    for (const o of rows as any[]) {
      try {
        passes.push({
          title_th: o.pass_routes?.title_th ?? '', title_en: o.pass_routes?.title_en ?? '',
          expires_at: o.expires_at, links: passLinks(site, await openToken(o.access_token_enc)),
        });
      } catch (e) { console.error('pass-resend-link: could not open a token', o.id, String((e as Error)?.message ?? e).slice(0, 120)); }
    }
    if (!passes.length) return new Response('ok', { status: 200 });
    const to = (rows[0] as any).buyer_email as string;
    const { subject, html } = resendEmailHtml((rows[0] as any).locale === 'th' ? 'th' : 'en', passes);
    const r = await sendEmail(to, subject, html);
    if (!r.sent) console.error('pass-resend-link: email not sent', r.error);
  } catch (e) {
    console.error('pass-resend-link failed', String((e as Error)?.message ?? e).slice(0, 200));
  }
  return new Response('ok', { status: 200 });
});
