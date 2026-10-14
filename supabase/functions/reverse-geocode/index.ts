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
  const rl = await checkRateLimit(req, { name: 'reverse-geocode', userId: auth.userId, userMax: 30, ipMax: 60, windowSec: 60 });
  if (!rl.ok && rl.response) return rl.response;
  try {
    const { lat, lng } = await req.json();
    if (typeof lat !== 'number' || typeof lng !== 'number') {
      return new Response(JSON.stringify({ error: 'lat/lng required' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    if (!Deno.env.get('GOOGLE_MAPS_API_KEY')) {
      return new Response(JSON.stringify({ error: 'Maps credentials missing' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const url = `/maps/api/geocode/json?latlng=${lat},${lng}&result_type=locality|administrative_area_level_1&language=en`;
    const res = await gmapsFetch(url);
    if (!res.ok) {
      const text = await res.text();
      console.warn('reverse-geocode upstream failed', res.status, text);
      return new Response(JSON.stringify({ error: 'geocode_unavailable', fallback: true, label: null }), {
        status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const data = await res.json();
    const result = data?.results?.[0];
    let locality = '';
    let country = '';
    for (const c of result?.address_components || []) {
      if (c.types.includes('locality') || c.types.includes('administrative_area_level_1')) {
        if (!locality) locality = c.long_name;
      }
      if (c.types.includes('country')) country = c.long_name;
    }
    const label = locality && country
      ? `${locality}, ${country}`
      : (result?.formatted_address || null);
    return new Response(JSON.stringify({ label, locality, country, lat, lng, fallback: !label }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    console.warn('reverse-geocode error', String(e));
    return new Response(JSON.stringify({ error: 'geocode_unavailable', fallback: true, label: null }), {
      status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
