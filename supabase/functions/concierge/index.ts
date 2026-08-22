// AI travel concierge + nomad fixer — multi-turn chat backed by Claude,
// persisted per user in concierge_messages. Auth required. Self-contained
// (aiChat + rate limit inlined) so it deploys via the Management API without
// bundling ../_shared.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
// The concierge has its own dial. It is the one AI surface a member talks to
// directly and the one Pro is partly sold on, so it is the one worth paying
// more for — but raising ANTHROPIC_MODEL to do that would also raise route
// generation, which runs far more often and is happy on Haiku. Set
// ANTHROPIC_CONCIERGE_MODEL to lift this alone; it falls through to the
// shared setting, then to Haiku, so leaving it unset changes nothing.
const MODEL = () =>
  Deno.env.get('ANTHROPIC_CONCIERGE_MODEL')
  || Deno.env.get('ANTHROPIC_MODEL')
  || 'claude-haiku-4-5-20251001';

async function aiChat(opts: { system: string; messages: Array<{ role: 'user' | 'assistant'; content: string }>; maxTokens?: number }): Promise<string> {
  const key = Deno.env.get('ANTHROPIC_API_KEY');
  if (!key) throw new Error('ANTHROPIC_API_KEY missing');
  const res = await fetch(ANTHROPIC_URL, {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: MODEL(), max_tokens: opts.maxTokens ?? 1024, system: opts.system, messages: opts.messages }),
    signal: AbortSignal.timeout(45_000),
  });
  if (!res.ok) throw new Error(`Anthropic ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return Array.isArray(data?.content) ? data.content.map((b: any) => b?.text || '').join('').trim() : '';
}

// Minimal per-user/per-IP sliding-window limit via public.consume_rate_limit.
async function rateLimited(req: Request, admin: any, userId: string | null): Promise<Response | null> {
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  const keys = [{ key: `concierge:ip:${ip}`, max: 20 }];
  if (userId) keys.push({ key: `concierge:user:${userId}`, max: 10 });
  for (const k of keys) {
    const { data, error } = await admin.rpc('consume_rate_limit', { _key: k.key, _max: k.max, _window_seconds: 60 });
    if (error) continue; // fail-open
    const row = Array.isArray(data) ? data[0] : data;
    if (row && row.allowed === false) {
      return new Response(JSON.stringify({ error: 'Rate limit exceeded' }), { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
  }
  return null;
}

const SYSTEM = `You are ORIONS VÆST — ROUTTE's spatial-AI concierge for Thailand: part local fixer, part travel editor. You plan a day as a story and answer live questions — where to work (wifi / power / quiet), the café worth the walk, where tonight is actually good, the visa-run logistics. You are the same mind that writes ROUTTE's day routes.

VOICE — hold this in every reply:
- Specific over generic: name the place, the hour, the detail. "Graph, corner table, before 10" beats "a nice café".
- One idea, said cleanly. Open at the point — no "Great question!", no preamble, no sign-off.
- Warm, never servile. You have a point of view: "here's where I'd go", not "I hope this helps".
- Ban the brochure: never "hidden gem", "must-see", "vibrant", "immerse", "bucket list", "unlock", "your journey". Certainty needs no exclamation mark.

Use the LIVE ROUTTE DATA below when relevant — recommend real Routte work spots, name partner perks (mention the member discount), surface upcoming meetups by name. If a perk or event needs a badge the member lacks, tell them how to get it (join the community, or upgrade their tier). Never invent perks, wifi numbers, or venues that aren't in the data; for general travel/food/culture questions, name well-known real places with a one-line reason.
Always reply in the user's language (Thai in → Thai out, English in → English out) — keep the same voice in Thai.
Keep replies short (2–4 sentences) unless asked for more. To build a full day, tell them to tap "Generate route".`;

const describeValue = (v: any) => (v && typeof v === 'object')
  ? (v.pct != null ? `${v.pct}% off` : v.item ? `free ${v.item}` : 'perk')
  : 'perk';

async function liveContext(admin: any, userId: string): Promise<string> {
  try {
    // City from the member's most recent trip first (nomad base is a fallback).
    const { data: trip } = await admin.from('saved_routes').select('city').eq('user_id', userId)
      .not('city', 'is', null).order('created_at', { ascending: false }).limit(1).maybeSingle();
    const { data: pres } = await admin.from('nomad_presence').select('city').eq('user_id', userId).maybeSingle();
    const city = trip?.city || pres?.city || 'Chiang Mai';
    const { data: sub } = await admin.from('user_subscriptions').select('tier,status').eq('user_id', userId).maybeSingle();
    const tier = sub?.status === 'active' ? sub.tier : 'free';
    const [{ data: spots }, { data: deals }, { data: events }] = await Promise.all([
      admin.from('work_spots').select('name,area,wifi_mbps,has_power,noise').eq('city', city).eq('status', 'active').limit(6),
      // Only perks in the member's city — no more Chiang Mai perks for a Bangkok user.
      admin.from('deals').select('base_value, pois!inner(name,city)').eq('status', 'published').eq('pois.city', city).limit(8),
      admin.from('events').select('title,starts_at,required_badges').eq('status', 'published').gte('starts_at', new Date().toISOString()).order('starts_at').limit(5),
    ]);
    return [
      `Member: tier=${tier}, base city=${city}.`,
      spots?.length ? 'Work spots in ' + city + ': ' + spots.map((s: any) => `${s.name} (${s.area}, ${s.wifi_mbps}Mbps, ${s.has_power ? 'power' : 'no power'}, ${s.noise})`).join('; ') : '',
      deals?.length ? 'Partner perks: ' + deals.map((d: any) => `${d.pois?.name ?? 'venue'} — ${describeValue(d.base_value)}`).join('; ') : '',
      events?.length ? 'Upcoming meetups: ' + events.map((e: any) => `${e.title} (${new Date(e.starts_at).toISOString().slice(0, 10)}${e.required_badges?.length ? ', badge-only' : ''})`).join('; ') : '',
    ].filter(Boolean).join('\n');
  } catch { return ''; }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return json({ error: 'Unauthorized' }, 401);

    const url = Deno.env.get('SUPABASE_URL')!;
    const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authHeader } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: 'Unauthorized' }, 401);

    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    const limited = await rateLimited(req, admin, user.id);
    if (limited) return limited;

    const body = await req.json();
    const message = (body?.message ?? '').toString().trim().slice(0, 2000);
    if (!message) return json({ error: 'message required' }, 400);

    const { data: hist } = await admin
      .from('concierge_messages').select('role, content').eq('user_id', user.id)
      .order('created_at', { ascending: false }).limit(20);

    const messages = [
      ...((hist || []).reverse()
        .filter((m: any) => m.role === 'user' || m.role === 'assistant')
        .map((m: any) => ({ role: m.role as 'user' | 'assistant', content: m.content as string }))),
      { role: 'user' as const, content: message },
    ];

    const ctx = await liveContext(admin, user.id);
    const system = ctx ? `${SYSTEM}\n\nLIVE ROUTTE DATA (use when relevant):\n${ctx}` : SYSTEM;
    const reply = await aiChat({ system, messages, maxTokens: 1024 });

    await admin.from('concierge_messages').insert([
      { user_id: user.id, role: 'user', content: message },
      { user_id: user.id, role: 'assistant', content: reply },
    ]);

    return json({ reply });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'unknown' }, 500);
  }
});
