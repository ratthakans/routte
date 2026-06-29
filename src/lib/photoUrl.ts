/**
 * Resolve a stored POI photo URL into a URL the browser can actually load.
 *
 * Google Places (New) photo URLs come in 3 flavors:
 *   1. Gateway URL:    https://connector-gateway.lovable.dev/google_maps/places/v1/{photoName}/media?...
 *   2. Direct Google:  https://places.googleapis.com/v1/{photoName}/media?key=...
 *   3. Already proxied (our place-photo edge function)
 *
 * (1) requires backend auth headers — <img> can't send them, always 401.
 * (2) requires the browser API key whose referrer allowlist is fragile.
 * Both are unreliable, so we route everything through our `place-photo`
 * edge function which streams the bytes back with proper auth + caching.
 */
const PROJECT_ID = import.meta.env.VITE_SUPABASE_PROJECT_ID as string | undefined;
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const FN_BASE = SUPABASE_URL
  ? `${SUPABASE_URL}/functions/v1/place-photo`
  : PROJECT_ID
    ? `https://${PROJECT_ID}.supabase.co/functions/v1/place-photo`
    : '';

const GATEWAY_PREFIX = 'https://connector-gateway.lovable.dev/google_maps/';
const GOOGLE_DIRECT_PREFIX = 'https://places.googleapis.com/';

const extractPhotoName = (raw: string): string | null => {
  // We want a path like "places/{placeId}/photos/{ref}"
  try {
    let path = raw;
    if (raw.startsWith(GATEWAY_PREFIX)) {
      path = raw.slice(GATEWAY_PREFIX.length); // "places/v1/places/.../photos/.../media?..."
    } else if (raw.startsWith(GOOGLE_DIRECT_PREFIX)) {
      const u = new URL(raw);
      path = u.pathname.replace(/^\//, ''); // "v1/places/.../photos/.../media"
    } else {
      return null;
    }
    path = path.replace(/^places\/v1\//, '').replace(/^v1\//, '');
    path = path.replace(/\/media.*$/, '');
    return /^places\/[^/]+\/photos\/[^/]+/.test(path) ? path : null;
  } catch {
    return null;
  }
};

export const resolvePhotoUrl = (stored?: string | null, width = 800): string | undefined => {
  if (!stored) return undefined;
  // Already proxied via our function — pass through
  if (FN_BASE && stored.startsWith(FN_BASE)) return stored;
  const name = extractPhotoName(stored);
  if (!name) return stored; // unknown host (e.g. user-uploaded image) — pass through
  if (!FN_BASE) return undefined;
  return `${FN_BASE}?name=${encodeURIComponent(name)}&w=${width}`;
};
