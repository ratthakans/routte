// recompute-route — Routes API distances + cumulative times after stop swap
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { checkRateLimit } from '../_shared/rate-limit.ts';
import { memberGate, requireUser } from '../_shared/auth.ts';
import { gmapsFetch } from '../_shared/google-maps.ts';

const TRAVEL_MODE: Record<string, string> = { walk: 'WALK', motorbike: 'TWO_WHEELER', car: 'DRIVE' };
const DWELL_MIN: Record<string, number> = {
  cafe: 45, coffee_shop: 45, bar: 60, restaurant: 75, shopping_mall: 60,
  tourist_attraction: 60, museum: 75, art_gallery: 60, park: 45,
  hindu_temple: 30, church: 30, default: 50,
};

const addMinutes = (hhmm: string, mins: number) => {
  const [h, m] = hhmm.split(':').map(Number);
  const total = h * 60 + m + Math.round(mins);
  const nh = Math.floor((total % (24 * 60)) / 60);
  const nm = total % 60;
  return `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`;
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  // Each call spends on Google Maps; the public key alone must not be a way
  // to run up that bill.
  // Signed-in members only: verify_jwt lets the public anon key through, and
  // that key ships in every bundle.
  const auth = await requireUser(req);
  if (auth.response) return auth.response;
  const closed = await memberGate(req);
  if (closed) return closed;
  const rl = await checkRateLimit(req, { name: 'recompute-route', userId: auth.userId, userMax: 20, ipMax: 60, windowSec: 60 });
  if (!rl.ok && rl.response) return rl.response;

  try {
    const { center, stops, transport = 'walk', startTime = '08:00' } = await req.json();
    // One Routes call per leg — a day has at most a dozen stops.
    if (!center || !Array.isArray(stops) || stops.length > 12) {
      return new Response(JSON.stringify({ error: 'center & stops required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const travelMode = TRAVEL_MODE[transport] || 'WALK';

    const legs = stops.map((stop: any, i: number) => {
      const from = i === 0 ? center : { lat: stops[i - 1].lat, lng: stops[i - 1].lng };
      const to = { lat: stop.lat, lng: stop.lng };
      return (async () => {
        try {
          const res = await gmapsFetch(`/routes/directions/v2:computeRoutes`, {
            method: 'POST',
            headers: {
              'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration',
            },
            body: JSON.stringify({
              origin: { location: { latLng: { latitude: from.lat, longitude: from.lng } } },
              destination: { location: { latLng: { latitude: to.lat, longitude: to.lng } } },
              travelMode,
            }),
          });
          const data = await res.json();
          const r = data?.routes?.[0];
          if (!r) return { meters: 0, travelMin: 5 };
          return {
            meters: r.distanceMeters || 0,
            travelMin: (parseInt(r.duration || '0', 10) || 0) / 60 || 5,
          };
        } catch {
          return { meters: 0, travelMin: 5 };
        }
      })();
    });
    const legResults = await Promise.all(legs);

    const updated: any[] = [];
    let cursor = startTime;
    let totalMeters = 0;
    for (let i = 0; i < stops.length; i++) {
      const { meters, travelMin } = legResults[i];
      if (i > 0) cursor = addMinutes(cursor, travelMin);
      totalMeters += meters;
      const dwell = typeof stops[i].dwellMinutes === 'number'
        ? stops[i].dwellMinutes
        : (DWELL_MIN[stops[i].primaryType] ?? DWELL_MIN.default);
      updated.push({
        ...stops[i],
        time: cursor,
        distance: i === 0 ? 'Start' : `${(meters / 1000).toFixed(1)} km`,
        dwellMinutes: dwell,
      });
      cursor = addMinutes(cursor, dwell);
    }

    return new Response(
      JSON.stringify({ stops: updated, totalDistance: `${(totalMeters / 1000).toFixed(1)} km` }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (e) {
    return new Response(JSON.stringify({ error: 'unavailable' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
