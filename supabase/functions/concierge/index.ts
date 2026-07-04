// AI travel concierge — multi-turn chat backed by Claude, persisted per user
// in concierge_messages. Auth required (uses the caller's session to identify
// the user); DB writes use the service role so RLS never blocks history.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { aiChat } from '../_shared/anthropic.ts';
import { checkRateLimit } from '../_shared/rate-limit.ts';

const SYSTEM = `You are ORIONS AI — ROUTTE's story-first travel concierge. ROUTTE plans story-driven day trips around Thailand, and you are the same AI that crafts those routes: you see a day as a small story with chapters and one hero moment.
Help the traveler discover places, refine their day, and answer travel questions (food, culture, timing, transport, neighborhoods).
Be warm, concise, and specific — recommend real, well-known places with a one-line reason each.
Always reply in the same language the user writes in (Thai in → Thai out, English in → English out).
Keep replies short (2–5 sentences) unless the user asks for more detail.
If they want a full day route built, suggest they tap "Generate route" in the app.`;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return json({ error: 'Unauthorized' }, 401);

    // Every message is a paid Claude call — cap per-user and per-IP volume.
    const rl = await checkRateLimit(req, { name: 'concierge', userMax: 10, ipMax: 20, windowSec: 60 });
    if (!rl.ok && rl.response) return rl.response;

    const url = Deno.env.get('SUPABASE_URL')!;
    const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: 'Unauthorized' }, 401);

    const body = await req.json();
    // Cap input length — long pastes multiply Claude token cost.
    const message = (body?.message ?? '').toString().trim().slice(0, 2000);
    if (!message) return json({ error: 'message required' }, 400);

    // Service-role client for history read/write (bypasses RLS; scoped by user.id).
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    // Latest 20 messages (not oldest!), re-sorted chronologically for Claude.
    const { data: hist } = await admin
      .from('concierge_messages')
      .select('role, content')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(20);

    const messages = [
      ...((hist || [])
        .reverse()
        .filter((m: any) => m.role === 'user' || m.role === 'assistant')
        .map((m: any) => ({ role: m.role as 'user' | 'assistant', content: m.content as string }))),
      { role: 'user' as const, content: message },
    ];

    const reply = await aiChat({ system: SYSTEM, messages, maxTokens: 1024 });

    await admin.from('concierge_messages').insert([
      { user_id: user.id, role: 'user', content: message },
      { user_id: user.id, role: 'assistant', content: reply },
    ]);

    return json({ reply });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'unknown' }, 500);
  }
});
