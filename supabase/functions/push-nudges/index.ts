// Scheduled retention nudges — invoked by pg_cron (see the
// referral_give_get_push_nudges migration), guarded by the same shared
// secret as send-push. Two modes:
//   weekend     — Saturday-morning "plan your day" to everyone with a device
//   stale_route — users who generated a route 24-72h ago but never started a
//                 trip since → "your ROUTTE is waiting"
// Fan-out goes through the existing send-push function so FCM auth lives in
// exactly one place.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { hasSecret } from '../_shared/auth.ts';

const PUSH_URL = `${Deno.env.get('SUPABASE_URL')}/functions/v1/send-push`;

async function push(secret: string, user_id: string, title: string, body: string) {
  try {
    await fetch(PUSH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-push-secret': secret },
      body: JSON.stringify({ user_id, title, body }),
    });
  } catch { /* best-effort */ }
}

Deno.serve(async (req) => {
  // Fail closed: an unset PUSH_SECRET must reject (not accept an empty header).
  if (!hasSecret(req, 'x-push-secret', 'PUSH_SECRET')) {
    return new Response('forbidden', { status: 403 });
  }
  const secret = Deno.env.get('PUSH_SECRET')!;

  const { mode } = await req.json().catch(() => ({ mode: '' }));
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  let sent = 0;

  if (mode === 'weekend') {
    // Everyone with a registered device (capped — fine at pilot scale).
    const { data } = await admin.from('device_tokens').select('user_id').limit(2000);
    const users = [...new Set((data || []).map((r: any) => r.user_id as string))];
    for (const uid of users) {
      await push(secret, uid, 'Saturday looks good ☀️',
        'Let Routte turn today into a story — one tap, one perfect day.');
      sent++;
    }
  } else if (mode === 'stale_route') {
    // Generated 24-72h ago…
    const { data: gens } = await admin.from('route_generations')
      .select('user_id, created_at')
      .gte('created_at', new Date(Date.now() - 72 * 3600_000).toISOString())
      .lte('created_at', new Date(Date.now() - 24 * 3600_000).toISOString());
    const candidates = new Map<string, string>();
    (gens || []).forEach((g: any) => {
      const cur = candidates.get(g.user_id);
      if (!cur || g.created_at > cur) candidates.set(g.user_id, g.created_at);
    });
    if (candidates.size) {
      // …with no trip started since that generation…
      const { data: starts } = await admin.from('analytics_events')
        .select('user_id, created_at')
        .eq('event', 'trip_started')
        .gte('created_at', new Date(Date.now() - 72 * 3600_000).toISOString());
      (starts || []).forEach((s: any) => {
        const gen = candidates.get(s.user_id);
        if (gen && s.created_at > gen) candidates.delete(s.user_id);
      });
      // …and a device to reach.
      const ids = [...candidates.keys()];
      const { data: toks } = await admin.from('device_tokens').select('user_id').in('user_id', ids);
      const reachable = [...new Set((toks || []).map((r: any) => r.user_id as string))];
      for (const uid of reachable) {
        await push(secret, uid, 'Your ROUTTE is waiting 🧭',
          'The day you planned is still ready — start the first chapter.');
        sent++;
      }
    }
  } else {
    return new Response(JSON.stringify({ error: 'bad_mode' }), { status: 400 });
  }

  return new Response(JSON.stringify({ ok: true, mode, sent }), {
    status: 200, headers: { 'Content-Type': 'application/json' },
  });
});
