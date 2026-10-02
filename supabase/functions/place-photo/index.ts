// Place photo proxy — streams Google Places (New) photo media via the
// connector gateway, so browsers don't need a Google API key and aren't
// blocked by referrer restrictions.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { gmapsFetch } from '../_shared/google-maps.ts';
import { checkRateLimit } from '../_shared/rate-limit.ts';

async function sha1(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Accepts: ?name=places/{placeId}/photos/{photoRef}  (preferred)
//      or: ?path=places/v1/places/{placeId}/photos/{photoRef}/media
//      or: ?u=<full gateway/google url>
// Optional: &w=800
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const url = new URL(req.url);
    const w = Math.min(1600, Math.max(120, parseInt(url.searchParams.get('w') || '800', 10) || 800));
    let photoPath = url.searchParams.get('name') || '';
    const rawPath = url.searchParams.get('path') || '';
    const u = url.searchParams.get('u') || '';

    if (!photoPath && rawPath) {
      // strip optional "places/v1/" prefix
      photoPath = rawPath.replace(/^\/?places\/v1\//, '').replace(/\/media.*$/, '');
    }
    if (!photoPath && u) {
      try {
        const parsed = new URL(u);
        const idx = parsed.pathname.indexOf('/places/');
        if (idx >= 0) {
          photoPath = parsed.pathname.slice(idx + 1).replace(/\/media.*$/, '');
          // ensure it doesn't start with "v1/"
          photoPath = photoPath.replace(/^v1\//, '');
        }
      } catch { /* noop */ }
    }

    // Exactly one photo resource: no `..`, query or fragment can turn this
    // proxy into a Place Details call on our key.
    if (!photoPath || !/^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/.test(photoPath)) {
      return new Response(JSON.stringify({ error: 'invalid photo reference' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!Deno.env.get('GOOGLE_MAPS_API_KEY')) {
      return new Response(JSON.stringify({ error: 'maps not configured' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Strong ETag derived from photo path + width — stable across requests,
    // lets browsers/CDN return 304 instead of re-streaming bytes.
    const etag = `"pp-${await sha1(`${photoPath}|${w}`)}"`;
    const inm = req.headers.get('if-none-match');
    if (inm && inm === etag) {
      return new Response(null, {
        status: 304,
        headers: {
          ...corsHeaders,
          'ETag': etag,
          'Cache-Control': 'public, max-age=2592000, immutable',
        },
      });
    }

    // Rate limit AFTER the 304 short-circuit (cached clients are free) but
    // BEFORE the paid Google fetch — this endpoint is public (loaded via <img>).
    const rl = await checkRateLimit(req, { name: 'place-photo', ipMax: 120, windowSec: 60 });
    if (!rl.ok && rl.response) return rl.response;

    const res = await gmapsFetch(
      `/places/v1/${photoPath}/media?maxWidthPx=${w}&skipHttpRedirect=false`,
      { redirect: 'follow' },
    );

    if (!res.ok) {
      return new Response(JSON.stringify({ error: `upstream ${res.status}` }), {
        status: res.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const contentType = res.headers.get('content-type') || 'image/jpeg';
    return new Response(res.body, {
      status: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=2592000, immutable',
        'ETag': etag,
      },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : 'unknown' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
