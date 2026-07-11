// AI-curated vibe suggestions + contextual bandit (epsilon-greedy 90/10).
// Modes:
//   - default (no action): returns 4 vibes (impressions logged in vibe_performance)
//   - action: "tap"       : logs a tap for vibeType×daypart×persona
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { checkRateLimit } from '../_shared/rate-limit.ts';
import { aiJson } from '../_shared/anthropic.ts';

const EPSILON = 0.1;

interface Vibe {
  id: string;
  title: string;
  subtitle: string;
  narrative: string;
  daypart: 'morning' | 'afternoon' | 'evening' | 'night';
  interests: string[];
  mood: string;
  iconKey: 'coffee' | 'utensils' | 'camera' | 'moon' | 'sun' | 'cloud' | 'sparkles' | 'mountain';
}

function fallback(daypart: string): Vibe[] {
  const dp = (daypart as Vibe['daypart']) || 'morning';
  const list: Vibe[] = [
    { id: 'fb-morn', title: 'Slow morning', subtitle: 'Cafés + heritage', narrative: 'Open the day quietly with coffee and old walls.', daypart: 'morning', interests: ['Coffee', 'Heritage'], mood: 'Cozy', iconKey: 'coffee' },
    { id: 'fb-aft', title: 'Lunch & craft', subtitle: 'Food + markets', narrative: 'Eat well, wander markets, follow the craft.', daypart: 'afternoon', interests: ['Food', 'Art'], mood: 'Curious', iconKey: 'utensils' },
    { id: 'fb-eve', title: 'Golden hour', subtitle: 'Sunset viewpoints', narrative: 'Chase the light to the best lookout in town.', daypart: 'evening', interests: ['Viewpoint', 'Photo'], mood: 'Magical', iconKey: 'camera' },
    { id: 'fb-night', title: 'Night market', subtitle: 'Street food + music', narrative: 'Loud, warm, alive — the city after dark.', daypart: 'night', interests: ['Food', 'Nightlife'], mood: 'Vibrant', iconKey: 'moon' },
  ];
  return list.sort((a, b) => (a.daypart === dp ? -1 : b.daypart === dp ? 1 : 0));
}

function buildAdmin() {
  const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
  const SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  return SUPABASE_URL && SERVICE_ROLE ? createClient(SUPABASE_URL, SERVICE_ROLE) : null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const rl = await checkRateLimit(req, { name: 'suggest-vibes', userMax: 60, ipMax: 120, windowSec: 60 });
  if (!rl.ok && rl.response) return rl.response;

  try {
    const body = await req.json().catch(() => ({}));

    // -------- Tap reporting --------
    if (body.action === 'tap') {
      const admin = buildAdmin();
      if (!admin) return new Response(JSON.stringify({ ok: false }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      const vibe_type = String(body.iconKey || body.vibeType || 'unknown');
      const daypart = String(body.daypart || 'morning');
      const persona = String(body.persona || 'unknown');
      // Atomic upsert + increment in one round-trip
      await admin.rpc('bump_vibe_perf', {
        _vibe_type: vibe_type, _daypart: daypart, _persona: persona, _taps: 1, _impressions: 0,
      });
      return new Response(JSON.stringify({ ok: true }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const city: string = (body.city || 'Lampang').toString().trim();
    const daypart: string = body.daypart || 'morning';
    const interests: string[] = Array.isArray(body.interests) ? body.interests : [];
    const mood: string | null = body.mood || null;
    const tasteProfile = body.tasteProfile || null;
    const persona = String(tasteProfile?.persona || 'unknown');

    const admin = buildAdmin();

    // -------- Bandit: read top-CTR vibe types for this persona×daypart --------
    let topVibeHint: string[] = [];
    if (admin && Math.random() > EPSILON) {
      try {
        const { data: rows } = await admin.from('vibe_performance')
          .select('vibe_type,impressions,taps')
          .eq('daypart', daypart).in('persona', [persona, 'unknown'])
          .gte('impressions', 5)
          .limit(20);
        topVibeHint = (rows || [])
          .map((r: any) => ({ k: r.vibe_type, ctr: (r.taps + 1) / (r.impressions + 2) }))
          .sort((a, b) => b.ctr - a.ctr).slice(0, 3).map((r: any) => r.k);
      } catch { /* ignore */ }
    }

    // -------- Grounding: top 30 POIs in this city --------
    let grounding: { name: string; category: string }[] = [];
    try {
      if (admin) {
        const { data } = await admin.from('pois')
          .select('name,category').eq('is_active', true)
          .ilike('city', `${city.split(',')[0].trim()}%`).limit(30);
        grounding = (data || []).map((r: any) => ({ name: r.name, category: r.category || 'place' }));
      }
    } catch {/* ignore */}

    const vibesOrFallback = () => fallback(daypart);

    if (!Deno.env.get('ANTHROPIC_API_KEY')) {
      const vibes = vibesOrFallback();
      return new Response(JSON.stringify({ vibes, fallback: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const sys = `You are ORIONS VÆST, ROUTTE's vibe curator. Suggest exactly 4 day-vibes for a traveler in ${city}.
- The first vibe MUST match the current daypart "${daypart}" and be the strongest match for the user.
- The other 3 should cover the next-best moments, mixing the user's tasteProfile/interests with ONE "stretch" that gently expands their horizon.
- ${topVibeHint.length ? `Bias toward vibes with iconKey in [${topVibeHint.join(', ')}] (these convert best for this persona×daypart) when they fit.` : 'No prior data — explore broadly.'}
- AVOID categories the user dislikes: ${(tasteProfile?.disliked_categories || []).join(', ') || 'none'}
- narrative: ONE evocative sensory sentence (max 90 chars), second-person ("you").
- Use the grounding POI list as inspiration; never name a specific POI in titles.
- iconKey must be ONE of: coffee, utensils, camera, moon, sun, cloud, sparkles, mountain.
Output strict JSON only.`;

    const user = `City: ${city}
Daypart: ${daypart}
User interests: ${interests.join(', ') || 'unknown'}
User mood: ${mood || 'open'}
User persona: ${persona} (confidence ${(tasteProfile?.confidence ?? 0).toFixed?.(2) || '0'})
User pace: ${tasteProfile?.pace || 'balanced'}

Grounding POIs (this city):
${JSON.stringify(grounding)}

Respond JSON:
{
  "vibes": [
    {
      "id": "v1",
      "title": "<2-3 words>",
      "subtitle": "<2-5 words>",
      "narrative": "<one sensory sentence ≤90 chars>",
      "daypart": "morning"|"afternoon"|"evening"|"night",
      "interests": ["..","..", ".."],
      "mood": "<one word>",
      "iconKey": "coffee"|"utensils"|"camera"|"moon"|"sun"|"cloud"|"sparkles"|"mountain"
    }
  ]
}`;

    let parsed: any;
    try {
      parsed = await aiJson({ system: sys, user, maxTokens: 2000 });
    } catch (e) {
      console.warn('suggest-vibes AI failed', (e as Error).message);
      return new Response(JSON.stringify({ vibes: vibesOrFallback(), fallback: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const vibes: Vibe[] = Array.isArray(parsed.vibes) ? parsed.vibes.slice(0, 4) : [];
    if (vibes.length < 4) {
      return new Response(JSON.stringify({ vibes: vibesOrFallback(), fallback: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // -------- Log impressions (fire-and-forget, atomic) --------
    if (admin) {
      Promise.all(vibes.map((v) => admin.rpc('bump_vibe_perf', {
        _vibe_type: v.iconKey, _daypart: v.daypart, _persona: persona, _taps: 0, _impressions: 1,
      }))).catch(() => {});
    }

    return new Response(JSON.stringify({ vibes, fallback: false, hints: topVibeHint }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    console.error('suggest-vibes error', (e as Error).message);
    return new Response(JSON.stringify({ vibes: fallback('morning'), fallback: true, error: (e as Error).message }), {
      status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
