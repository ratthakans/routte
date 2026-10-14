// Forward geocoding via Google Maps gateway — text → lat/lng
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { checkRateLimit } from '../_shared/rate-limit.ts';
import { requireUser } from '../_shared/auth.ts';
import { gmapsFetch } from '../_shared/google-maps.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  // Each call spends on Google Maps; the public key alone must not be a way
  // to run up that bill.
  // Signed-in members only: verify_jwt lets the public anon key through, and
  // that key ships in every bundle.
  const auth = await requireUser(req);
  if (auth.response) return auth.response;
  const rl = await checkRateLimit(req, { name: 'geocode-address', userId: auth.userId, userMax: 30, ipMax: 60, windowSec: 60 });
  if (!rl.ok && rl.response) return rl.response;
  try {
    const { query } = await req.json();
    if (!query || typeof query !== 'string') {
      return new Response(JSON.stringify({ error: 'query required' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const res = await gmapsFetch(
      `/maps/api/geocode/json?address=${encodeURIComponent(query)}&language=th`,
    );
    const data = await res.json();
    const loc = data?.results?.[0]?.geometry?.location;
    if (!loc) {
      return new Response(JSON.stringify({ error: 'not found', query }), {
        status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    return new Response(
      JSON.stringify({
        lat: loc.lat,
        lng: loc.lng,
        formatted: data.results[0].formatted_address,
        placeId: data.results[0].place_id,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (e) {
    return new Response(JSON.stringify({ error: 'unavailable' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
