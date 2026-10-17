// Launch-night emails (routte.to/launch).
//
//   { mode: 'received', email }  — public, called by the page right after a
//       registration: "we have your request, here is your ticket number".
//       Sends once per registration (received_email_at), so calling it again,
//       or for someone else's address, can't be used to spam anyone.
//   { mode: 'resend', email }    — public, "I lost my ticket": sends the
//       ticket link again, ONLY to the address stored on the registration.
//       The answer is always { ok: true } — whether or not the address is
//       registered — and never carries the ticket number or code. Rate
//       limited per network (5 / 10 min) and per address (3 / hour).
//   { mode: 'flush' }            — admin only: sends everything owed — the
//       "received" note to anyone who registered before email was on, and the
//       seat confirmation to everyone marked confirmed who hasn't had it.
//
// Needs RESEND_API_KEY and RESEND_FROM (a verified routte.to sender). Without
// them it sends nothing and records nothing, so a later flush catches up.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { checkRateLimit } from '../_shared/rate-limit.ts';
import { isAdmin } from '../_shared/auth.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

type Reg = { id: string; ticket_no: number; full_name: string; email: string; lang: 'th' | 'en'; status: string; checkin_code: string };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const no = (n: number) => `#${String(n).padStart(4, '0')}`;

// Launch night and opening day, as the launch keynote states them (owner
// decision 2026-10-17; was 7 / 10 November). Keep in step with
// launch_events.starts_at for 'cm-2026' and the website copy.
const NIGHT = { en: 'Saturday 19 December 2026', th: 'วันเสาร์ที่ 19 ธันวาคม 2569' };
const OPENS = { en: 'Tuesday 22 December', th: 'วันอังคารที่ 22 ธันวาคม' };

// The button opens the guest's own ticket (status, and the entry QR once confirmed).
function layout(title: string, lines: string[], cta: string, href = 'https://routte.to/launch') {
  return `<!doctype html><html><body style="margin:0;background:#0b0b0c;font-family:-apple-system,'Segoe UI',Tahoma,sans-serif;color:#f5f5f2">
<div style="max-width:520px;margin:0 auto;padding:40px 24px">
  <p style="font-size:13px;letter-spacing:4px;font-weight:700;margin:0 0 28px">ROUTTE</p>
  <h1 style="font-size:24px;line-height:1.35;margin:0 0 20px">${title}</h1>
  ${lines.map((l) => `<p style="font-size:15px;line-height:1.7;color:#c8c8c4;margin:0 0 12px">${l}</p>`).join('')}
  <p style="margin:28px 0"><a href="${href}" style="display:inline-block;background:#ff7a1a;color:#0b0b0c;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:12px">${cta}</a></p>
  <p style="font-size:12px;color:#6e6e73;margin-top:32px">Routte · One Nimman, Chiang Mai · routte.to</p>
</div></body></html>`;
}

function received(r: Reg) {
  const name = esc(r.full_name.split(' ')[0]);
  return r.lang === 'en'
    ? {
        subject: `Your Routte launch ticket ${no(r.ticket_no)}`,
        html: layout(`We have your request, ${name}.`, [
          `Ticket <b style="color:#ff7a1a">${no(r.ticket_no)}</b> · ${NIGHT.en} · One Nimman, Chiang Mai.`,
          'Seats are limited, so we confirm each guest before the night. Your ticket shows where your request stands, and the time and programme once they are announced.',
          `Routte opens to everyone in Chiang Mai on ${OPENS.en}.`,
        ], 'See your ticket', `https://routte.to/launch?t=${r.checkin_code}`),
      }
    : {
        subject: `บัตรคืนเปิดตัว Routte ${no(r.ticket_no)}`,
        html: layout(`ได้รับการลงทะเบียนแล้ว คุณ${name}`, [
          `บัตรเลขที่ <b style="color:#ff7a1a">${no(r.ticket_no)}</b> · ${NIGHT.th} · One Nimman เชียงใหม่`,
          'ที่นั่งมีจำนวนจำกัด เราจะยืนยันที่นั่งกับแขกแต่ละท่านก่อนวันงาน ดูสถานะ เวลา และกำหนดการได้ที่บัตรของคุณ',
          `Routte เปิดให้ทุกคนในเชียงใหม่ใช้ได้ตั้งแต่${OPENS.th}`,
        ], 'ดูบัตรของคุณ', `https://routte.to/launch?t=${r.checkin_code}`),
      };
}

function confirmed(r: Reg) {
  const name = esc(r.full_name.split(' ')[0]);
  return r.lang === 'en'
    ? {
        subject: `Your seat is confirmed — Routte launch night ${no(r.ticket_no)}`,
        html: layout(`See you on 19 December, ${name}.`, [
          `Your seat is confirmed. Ticket <b style="color:#ff7a1a">${no(r.ticket_no)}</b>.`,
          `${NIGHT.en} · One Nimman, Chiang Mai. Your ticket shows the time and programme as soon as they are announced.`,
          'Show your ticket at the door — on your phone is fine.',
        ], 'Open your ticket', `https://routte.to/launch?t=${r.checkin_code}`),
      }
    : {
        subject: `ยืนยันที่นั่งแล้ว · คืนเปิดตัว Routte ${no(r.ticket_no)}`,
        html: layout(`เจอกันวันที่ 19 ธันวาคม คุณ${name}`, [
          `ยืนยันที่นั่งของคุณแล้ว บัตรเลขที่ <b style="color:#ff7a1a">${no(r.ticket_no)}</b>`,
          `${NIGHT.th} · One Nimman เชียงใหม่ เวลาและกำหนดการจะขึ้นบนบัตรของคุณทันทีที่ประกาศ`,
          'แสดงบัตรนี้ที่หน้างาน เปิดจากมือถือได้เลย',
        ], 'เปิดบัตรของคุณ', `https://routte.to/launch?t=${r.checkin_code}`),
      };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const svc = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const key = Deno.env.get('RESEND_API_KEY');
    const from = Deno.env.get('RESEND_FROM');
    const body = await req.json().catch(() => ({}));
    const mode = body?.mode;

    const send = async (r: Reg, kind: 'received' | 'confirmed') => {
      const m = kind === 'received' ? received(r) : confirmed(r);
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to: r.email, subject: m.subject, html: m.html }),
      });
      const out = await res.json().catch(() => ({}));
      const col = kind === 'received' ? 'received_email_at' : 'confirmed_email_at';
      if (res.ok) {
        await svc.from('launch_registrations').update({ [col]: new Date().toISOString(), email_error: null }).eq('id', r.id);
        return true;
      }
      await svc.from('launch_registrations').update({ email_error: String(out?.message || res.status).slice(0, 300) }).eq('id', r.id);
      return false;
    };

    if (mode === 'received') {
      // register_launch stores the address lowercased, so an exact match is
      // right (ilike would read `_` and `%` in an address as wildcards).
      const email = String(body?.email || '').trim().toLowerCase();
      if (!email) return json({ error: 'missing_email' }, 400);
      if (!key || !from) return json({ sent: false, reason: 'not_configured' });
      const { data: r } = await svc.from('launch_registrations')
        .select('id,ticket_no,full_name,email,lang,status,checkin_code').eq('event', 'cm-2026').eq('email', email)
        .is('received_email_at', null).maybeSingle();
      if (!r) return json({ sent: false, reason: 'nothing_owed' });
      return json({ sent: await send(r as Reg, 'received') });
    }

    if (mode === 'resend') {
      // Same answer for every outcome below (sent, unknown address, limited,
      // email switched off) so the endpoint can't be used to find out who
      // registered. Only a missing/garbled address is told apart.
      const done = () => json({ ok: true });
      const email = String(body?.email || '').trim().toLowerCase();
      if (!email || email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: 'missing_email' }, 400);
      const rl = await checkRateLimit(req, { name: 'launch-resend', ipMax: 5, windowSec: 600 });
      if (!rl.ok) return done();
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(email));
      const tag = [...new Uint8Array(digest)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
      const { data: lim } = await svc.rpc('consume_rate_limit', { _key: `launch-resend:email:${tag}`, _max: 3, _window_seconds: 3600 });
      if ((Array.isArray(lim) ? lim[0] : lim)?.allowed === false) return done();
      if (!key || !from) return done();
      const { data: r } = await svc.from('launch_registrations')
        .select('id,ticket_no,full_name,email,lang,status,checkin_code').eq('event', 'cm-2026').eq('email', email).maybeSingle();
      if (!r) return done();
      // The ticket as it stands: a confirmed guest gets the confirmation, anyone
      // else the "we have your request" note — both link to their own ticket.
      // Sent after the answer where the runtime allows, so a registered and an
      // unregistered address take the same time to answer.
      const m = (r as Reg).status === 'confirmed' ? confirmed(r as Reg) : received(r as Reg);
      const sending = fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to: (r as Reg).email, subject: m.subject, html: m.html }),
      }).then(async (res) => {
        if (!res.ok) console.error('launch-email resend failed', res.status, String((await res.json().catch(() => ({})))?.message ?? '').slice(0, 200));
      }, (e) => console.error('launch-email resend threw', String(e).slice(0, 200)));
      // deno-lint-ignore no-explicit-any
      const rt = (globalThis as any).EdgeRuntime;
      if (rt?.waitUntil) rt.waitUntil(sending); else await sending;
      return done();
    }

    if (mode === 'flush') {
      const authHeader = req.headers.get('Authorization') || '';
      const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authHeader } } });
      const { data: { user } } = await userClient.auth.getUser();
      if (!user) return json({ error: 'unauthorized' }, 401);
      // has_role() pins _user_id to auth.uid(), which the service client
      // doesn't have — it refused every admin. Read user_roles directly.
      if (!(await isAdmin(svc, user.id))) return json({ error: 'forbidden' }, 403);
      if (!key || !from) return json({ sent: 0, failed: 0, reason: 'not_configured' });

      let sent = 0, failed = 0;
      // Resend allows a few requests a second; a flush of hundreds would
      // otherwise fail half-way on 429s. Whatever doesn't fit in this run's time
      // is still owed and goes out on the next flush.
      const started = Date.now();
      const pace = () => new Promise((r) => setTimeout(r, 300));
      const outOfTime = () => Date.now() - started > 100_000;
      const { data: owedReceived } = await svc.from('launch_registrations')
        .select('id,ticket_no,full_name,email,lang,status,checkin_code').eq('event', 'cm-2026').is('received_email_at', null).limit(200);
      const { data: owedConfirmed } = await svc.from('launch_registrations')
        .select('id,ticket_no,full_name,email,lang,status,checkin_code').eq('event', 'cm-2026').eq('status', 'confirmed').is('confirmed_email_at', null).limit(200);
      // A confirmed guest gets the confirmation; the "received" note would only
      // be noise on top of it, so it is marked done without sending.
      const confirmedIds = new Set((owedConfirmed || []).map((r: any) => r.id));
      for (const r of (owedReceived || []) as Reg[]) {
        if (outOfTime()) break;
        if (confirmedIds.has(r.id)) {
          await svc.from('launch_registrations').update({ received_email_at: new Date().toISOString() }).eq('id', r.id);
          continue;
        }
        (await send(r, 'received')) ? sent++ : failed++;
        await pace();
      }
      for (const r of (owedConfirmed || []) as Reg[]) {
        if (outOfTime()) break;
        (await send(r, 'confirmed')) ? sent++ : failed++;
        await pace();
      }
      return json({ sent, failed, more: outOfTime() });
    }

    return json({ error: 'unknown_mode' }, 400);
  } catch (e) {
    console.error('launch-email', e);
    return json({ error: 'failed' }, 500);
  }
});
