// v2 — Aggregates explicit + implicit signals from saved_routes, picks, wishlist,
// stop_feedback, trip_feedback into a single user_taste_profile row.
// Outputs persona + confidence + disliked_categories + pace + peak_hours.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

function topN(map: Map<string, number>, n: number): string[] {
  return Array.from(map.entries()).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);
}
function bump(map: Map<string, number>, key: string | null | undefined, by = 1) {
  if (!key) return;
  const k = key.toString().trim();
  if (!k) return;
  map.set(k, (map.get(k) || 0) + by);
}

function derivePersona(opts: {
  topCategories: string[]; topInterests: string[];
  transport: string | null; daypart: string | null;
}): string {
  const c = new Set(opts.topCategories.map((x) => x.toLowerCase()));
  const i = new Set(opts.topInterests.map((x) => x.toLowerCase()));
  if (c.has('coffee') || c.has('cafe') || i.has('coffee')) return 'Café Hopper';
  if (c.has('temple') || c.has('heritage') || i.has('heritage')) return 'Temple Wanderer';
  if (c.has('viewpoint') || i.has('photo') || i.has('viewpoint')) return 'Light Chaser';
  if (c.has('food') || i.has('food') || i.has('street food')) return 'Flavor Seeker';
  if (opts.daypart === 'night' || i.has('nightlife')) return 'Night Owl';
  if (opts.transport === 'motorbike' || opts.transport === 'car') return 'Open Road Explorer';
  if (c.has('art') || i.has('art')) return 'Creative Soul';
  return 'Quiet Voyager';
}

function hourToDaypart(h: number): string {
  if (h < 11) return 'morning';
  if (h < 16) return 'afternoon';
  if (h < 20) return 'evening';
  return 'night';
}

// Members live on Bangkok time; the edge runtime is UTC.
const bkkHour = (d: Date) => (d.getUTCHours() + 7) % 24;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));
    const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
    const SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const admin = createClient(SUPABASE_URL, SERVICE_ROLE);

    // Whose profile: the caller's own, from their token — never a userId in
    // the body (anyone with the public key could read and rewrite anyone's).
    // The service role (a cron, an admin tool) may name the user.
    const tok = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    let userId: string | null = null;
    if (tok && tok === SERVICE_ROLE) {
      userId = typeof body.userId === 'string' ? body.userId : null;
    } else if (tok.split('.').length === 3) {
      const { data: { user } } = await admin.auth.getUser(tok);
      userId = user?.id ?? null;
    }
    if (!userId) {
      return new Response(JSON.stringify({ error: 'unauthorized' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const interests = new Map<string, number>();
    const categories = new Map<string, number>();
    const moods = new Map<string, number>();
    const cities = new Map<string, number>();
    const transports = new Map<string, number>();
    const dayparts = new Map<string, number>();
    const peakHours = new Map<string, number>();
    const dislikedCats = new Map<string, number>();

    let totalRoutes = 0;
    let verifiedCount = 0;
    let totalStops = 0;
    let signalEvents = 0;       // counts toward confidence
    let positiveSignals = 0;    // 4-5★, dwell≥planned
    let negativeSignals = 0;    // skipped, <3★, dwell≪planned
    const paceVotes = { too_slow: 0, just_right: 0, too_rushed: 0 } as Record<string, number>;

    // ---- 1. Saved routes ----
    const { data: routes } = await admin
      .from('saved_routes')
      .select('city,transport,daypart,payload,completed_at')
      .eq('user_id', userId).limit(200);
    for (const r of (routes || []) as any[]) {
      totalRoutes++; signalEvents += 1;
      bump(cities, r.city); bump(transports, r.transport); bump(dayparts, r.daypart);
      const stops = r.payload?.stops || [];
      for (const s of stops) {
        totalStops++;
        bump(categories, s.category, 2);
        bump(moods, s.mood);
        if (s.verified || s.trustLevel === 'verified') verifiedCount++;
      }
    }

    // ---- 2. Picks ----
    const { data: pickRows } = await admin.from('picks').select('poi_id').eq('user_id', userId).limit(200);
    if (pickRows?.length) {
      signalEvents += pickRows.length;
      const ids = (pickRows as any[]).map((p) => p.poi_id);
      const { data: pickPois } = await admin.from('pois').select('category,mood,city,verified').in('id', ids);
      for (const p of (pickPois || []) as any[]) {
        bump(categories, p.category, 3); bump(moods, p.mood, 2); bump(cities, p.city);
        if (p.verified) verifiedCount++;
      }
    }

    // ---- 3. Wishlist ----
    const { data: wishRows } = await admin.from('wishlist').select('poi_id').eq('user_id', userId).limit(300);
    if (wishRows?.length) {
      signalEvents += wishRows.length;
      const ids = (wishRows as any[]).map((p) => p.poi_id);
      const { data: wishPois } = await admin.from('pois').select('category,mood,city').in('id', ids);
      for (const p of (wishPois || []) as any[]) {
        bump(categories, p.category, 1); bump(moods, p.mood, 1); bump(cities, p.city, 1);
      }
    }

    // ---- 4. Stop feedback — implicit dwell + skips ----
    const { data: stopFb } = await admin
      .from('stop_feedback')
      .select('visited,actual_dwell_minutes,rating,skipped_reason,poi_id,poi_name,tags,created_at')
      .eq('user_id', userId).limit(500);
    const stopPoiIds: string[] = [];
    for (const f of (stopFb || []) as any[]) {
      signalEvents += 1;
      if (f.poi_id) stopPoiIds.push(f.poi_id);
      const created = new Date(f.created_at);
      bump(peakHours, hourToDaypart(bkkHour(created)));
      if (f.visited) {
        positiveSignals += 1;
        if (typeof f.rating === 'number' && f.rating <= 2) negativeSignals += 1;
        if (typeof f.actual_dwell_minutes === 'number' && f.actual_dwell_minutes >= 25) positiveSignals += 1;
      } else {
        negativeSignals += 1;
      }
      for (const t of (f.tags || []) as string[]) bump(moods, t, 1);
    }
    // Pull POI categories for stop_feedback to learn dislikes
    if (stopPoiIds.length) {
      // poi_id in stop_feedback is text — may include `db:` prefix; strip if present
      const uuids = Array.from(new Set(stopPoiIds.map((s) => s.replace(/^db:/, ''))));
      const { data: sfPois } = await admin.from('pois').select('id,category').in('id', uuids);
      const catById = new Map<string, string>();
      for (const p of (sfPois || []) as any[]) catById.set(p.id, p.category);
      for (const f of (stopFb || []) as any[]) {
        const cleanId = (f.poi_id || '').replace(/^db:/, '');
        const cat = catById.get(cleanId);
        if (!cat) continue;
        if (f.visited && typeof f.rating === 'number' && f.rating >= 4) bump(categories, cat, 2);
        if (!f.visited || (typeof f.rating === 'number' && f.rating <= 2)) bump(dislikedCats, cat, 1);
      }
    }

    // ---- 5. Trip feedback — overall rating + pace ----
    const { data: tripFb } = await admin
      .from('trip_feedback')
      .select('overall_rating,pace_feedback,sentiment,created_at')
      .eq('user_id', userId).limit(200);
    for (const t of (tripFb || []) as any[]) {
      signalEvents += 2; // trip rating is high-signal
      if (t.overall_rating >= 4) positiveSignals += 2;
      if (t.overall_rating <= 2) negativeSignals += 2;
      if (t.pace_feedback && paceVotes[t.pace_feedback] !== undefined) paceVotes[t.pace_feedback] += 1;
      const created = new Date(t.created_at);
      bump(peakHours, hourToDaypart(bkkHour(created)));
    }

    // ---- 6. Profile-declared interests ----
    const { data: prof } = await admin.from('profiles')
      .select('interests,mood,transport,daypart').eq('user_id', userId).maybeSingle();
    if (prof) {
      (prof.interests || []).forEach((it: string) => bump(interests, it, 3));
      bump(moods, prof.mood, 2); bump(transports, prof.transport, 2); bump(dayparts, prof.daypart, 2);
    }

    const topInterests = topN(interests, 8);
    const topCategories = topN(categories, 8);
    const topMoods = topN(moods, 6);
    const topCities = topN(cities, 6);
    const topPeakHours = topN(peakHours, 2);
    const topDisliked = topN(dislikedCats, 5);
    const avgTransport = topN(transports, 1)[0] || null;
    const avgDaypart = topN(dayparts, 1)[0] || null;
    const verifiedRatio = totalStops > 0 ? +(verifiedCount / totalStops).toFixed(3) : 0;
    const persona = derivePersona({ topCategories, topInterests, transport: avgTransport, daypart: avgDaypart });

    // Confidence 0..1 — saturates around 25 weighted signals
    let confidence = Math.min(1, signalEvents / 25);
    // Penalise if negative outweighs positive
    if (positiveSignals + negativeSignals > 0) {
      const ratio = positiveSignals / (positiveSignals + negativeSignals);
      confidence = +(confidence * (0.6 + 0.4 * ratio)).toFixed(3);
    } else {
      confidence = +confidence.toFixed(3);
    }

    // Pace from trip feedback votes
    let pace: string | null = null;
    const paceWinner = Object.entries(paceVotes).sort((a, b) => b[1] - a[1])[0];
    if (paceWinner && paceWinner[1] > 0) {
      pace = paceWinner[0] === 'too_slow' ? 'relaxed'
        : paceWinner[0] === 'too_rushed' ? 'intense'
        : 'balanced';
    }

    const { error: upsertErr } = await admin.from('user_taste_profile').upsert({
      user_id: userId,
      top_interests: topInterests,
      top_categories: topCategories,
      top_moods: topMoods,
      top_cities: topCities,
      avg_transport: avgTransport,
      avg_daypart: avgDaypart,
      total_routes: totalRoutes,
      verified_poi_ratio: verifiedRatio,
      persona,
      confidence,
      disliked_categories: topDisliked,
      pace,
      peak_hours: topPeakHours,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' });
    if (upsertErr) throw upsertErr;

    return new Response(JSON.stringify({
      ok: true,
      profile: {
        topInterests, topCategories, topMoods, topCities,
        avgTransport, avgDaypart, totalRoutes, verifiedRatio,
        persona, confidence, disliked: topDisliked, pace, peakHours: topPeakHours,
        signals: { events: signalEvents, positive: positiveSignals, negative: negativeSignals },
      },
    }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (e) {
    console.error('refresh-taste-profile v2', (e as Error).message);
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
