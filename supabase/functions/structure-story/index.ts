// Turns what a venue owner types (or dictates) about their place into the
// Experience Object layers Routte routes on: the story, the person behind it,
// the moods it carries and the best time to come.
//
// It only structures — it never invents. Whatever it returns is a draft the
// owner edits and a curator reviews (poi_story_submissions) before any
// traveller sees it. The owner of the venue is the only caller allowed.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { checkRateLimit } from '../_shared/rate-limit.ts';
import { aiJson } from '../_shared/anthropic.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const MOODS = ['cozy', 'lively', 'quiet', 'romantic', 'nostalgic', 'creative', 'local', 'green', 'spiritual', 'late-night'];
const TIMES = ['early morning', 'morning', 'lunch', 'afternoon', 'golden hour', 'evening', 'late night'];

const SYSTEM = `You help a local business owner in Thailand describe their place for Routte, an app that sends travellers to places because of their story, not their advertising.

You are given the owner's own words. Turn them into structured fields. Rules:
- Use ONLY facts the owner wrote. Never invent a year, a family member, a recipe, an award or a number. If something is not there, leave the field null or empty.
- story: 2-4 sentences, 80-600 characters, in the SAME LANGUAGE the owner wrote in (Thai in, Thai out). Warm, specific, plain. Say why someone should experience this place. No marketing words ("best", "must-try", "amazing", "hidden gem", "ที่สุด", "ห้ามพลาด"), no exclamation marks, no emoji.
- host_name: the person's name if the owner gave one, else null. host_role: e.g. "owner", "chef", "third-generation potter" — only if stated or plainly implied.
- since_year: a 4-digit year only if the owner stated one (convert a Buddhist-era year by subtracting 543).
- moods: up to 3 from this list only: ${MOODS.join(', ')}.
- best_time: up to 2 from this list only: ${TIMES.join(', ')} — only if the owner's words support it.
Output strict JSON: {"story": "...", "host_name": null, "host_role": null, "since_year": null, "moods": [], "best_time": []}`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const rl = await checkRateLimit(req, { name: 'structure-story', userMax: 10, ipMax: 20, windowSec: 60 });
  if (!rl.ok && rl.response) return rl.response;

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return json({ error: 'Unauthorized' }, 401);
    const body = await req.json().catch(() => ({}));
    const poiId = String(body.poi_id || '');
    const raw = String(body.text || '').trim().slice(0, 2000);
    if (!poiId || raw.length < 20) return json({ error: 'Tell us a little more about your place first.' }, 400);

    const url = Deno.env.get('SUPABASE_URL')!;
    const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: 'Unauthorized' }, 401);

    // Owner only — this spends model calls, and a draft is only useful to the venue it describes.
    const { data: poi } = await userClient.from('pois').select('id,name,category,city,claimed_by').eq('id', poiId).maybeSingle();
    if (!poi || poi.claimed_by !== user.id) return json({ error: 'not_your_venue' }, 403);

    const out = await aiJson({
      system: SYSTEM,
      user: `Place: ${poi.name} (${poi.category || 'venue'}, ${poi.city || 'Thailand'})\n\nThe owner wrote:\n"""${raw}"""`,
      maxTokens: 600,
      model: 'claude-haiku-4-5-20251001',
    });

    const clean = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
    const year = Number(out?.since_year);
    return json({
      story: clean(out?.story, 1200),
      host_name: clean(out?.host_name, 80),
      host_role: clean(out?.host_role, 80),
      since_year: Number.isInteger(year) && year >= 1800 && year <= new Date().getFullYear() ? year : null,
      moods: (Array.isArray(out?.moods) ? out.moods : []).filter((m: unknown) => MOODS.includes(String(m))).slice(0, 3),
      best_time: (Array.isArray(out?.best_time) ? out.best_time : []).filter((m: unknown) => TIMES.includes(String(m))).slice(0, 2),
    });
  } catch (e) {
    console.error('[structure-story] failed:', String(e).slice(0, 300));
    return json({ error: 'Could not structure the story right now.' }, 500);
  }
});
