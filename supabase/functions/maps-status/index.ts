import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { gmapsFetch } from '../_shared/google-maps.ts';
import { checkRateLimit } from '../_shared/rate-limit.ts';

type Check = {
  name: string;
  ok: boolean;
  status: number;
  blocked: boolean;
  reason?: string;
  detail?: string;
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  // Public health check that fires paid Google calls — keep it metered.
  // Clients cache the result for 5 min (sessionStorage), so 6/min/IP is ample.
  const rl = await checkRateLimit(req, { name: 'maps-status', ipMax: 6, windowSec: 60 });
  if (!rl.ok && rl.response) return rl.response;

  if (!Deno.env.get('GOOGLE_MAPS_API_KEY')) {
    return new Response(JSON.stringify({
      overall: 'missing_credentials',
      message: 'Google Maps connector is not linked to this project.',
      checks: [],
    }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }

  const checks: Check[] = [];

  // 1. Geocoding (legacy)
  try {
    const r = await gmapsFetch(`/maps/api/geocode/json?latlng=13.7563,100.5018&language=en`);
    const text = await r.text();
    const blocked = /REQUEST_DENIED|REFERRER|API_KEY_HTTP_REFERRER_BLOCKED|API key not authorized/i.test(text);
    let detail = '';
    try {
      const j = JSON.parse(text);
      detail = j.error_message || j.status || '';
    } catch { detail = text.slice(0, 200); }
    checks.push({
      name: 'Geocoding API',
      ok: r.ok && !blocked && !/REQUEST_DENIED/.test(text),
      status: r.status,
      blocked,
      detail,
    });
  } catch (e) {
    checks.push({ name: 'Geocoding API', ok: false, status: 0, blocked: false, detail: String(e) });
  }

  // 2. Places API (New)
  try {
    const r = await gmapsFetch(`/places/v1/places:searchText`, {
      method: 'POST',
      headers: { 'X-Goog-FieldMask': 'places.id,places.displayName' },
      body: JSON.stringify({ textQuery: 'cafe in Bangkok', maxResultCount: 1 }),
    });
    const text = await r.text();
    const blocked = /REQUEST_DENIED|REFERRER|API_KEY_HTTP_REFERRER_BLOCKED|API key not authorized/i.test(text);
    let detail = '';
    try {
      const j = JSON.parse(text);
      detail = j?.error?.message || (j?.places ? `${j.places.length} result(s)` : '');
    } catch { detail = text.slice(0, 200); }
    checks.push({
      name: 'Places API (New)',
      ok: r.ok && !blocked,
      status: r.status,
      blocked,
      detail,
    });
  } catch (e) {
    checks.push({ name: 'Places API (New)', ok: false, status: 0, blocked: false, detail: String(e) });
  }

  const anyBlocked = checks.some(c => c.blocked);
  const allOk = checks.every(c => c.ok);
  const overall = allOk ? 'healthy' : anyBlocked ? 'blocked' : 'degraded';
  const message = allOk
    ? 'Google Maps & Places are working correctly.'
    : anyBlocked
      ? 'Google API key is blocked by HTTP referrer restriction. Reconnect with a server-side key without referrer restrictions.'
      : 'One or more Google Maps services are unavailable.';

  return new Response(JSON.stringify({ overall, message, checks, checkedAt: new Date().toISOString() }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});
