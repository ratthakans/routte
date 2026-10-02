// Direct Google Maps Platform client (replaces the Lovable connector gateway).
//
// The old code called https://connector-gateway.lovable.dev/google_maps<path>
// with a Lovable bearer token. This helper accepts the SAME <path> values and
// routes them straight to the correct Google host using GOOGLE_MAPS_API_KEY —
// so call sites only need to swap the function they import, not their paths.
//
//   /maps/api/...            -> https://maps.googleapis.com/maps/api/...   (?key=)
//   /places/v1/...           -> https://places.googleapis.com/v1/...       (X-Goog-Api-Key)
//   /routes/...              -> https://routes.googleapis.com/...          (X-Goog-Api-Key)

export function googleMapsKey(): string {
  const key = Deno.env.get('GOOGLE_MAPS_API_KEY');
  if (!key) throw new Error('GOOGLE_MAPS_API_KEY missing');
  return key;
}

export async function gmapsFetch(
  path: string,
  init: RequestInit & { headers?: Record<string, string> } = {},
): Promise<Response> {
  const key = googleMapsKey();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers || {}),
  };

  let url: string;
  if (path.startsWith('/maps/api/')) {
    // Legacy Maps/Geocoding/Places APIs — key goes in the query string.
    const sep = path.includes('?') ? '&' : '?';
    url = `https://maps.googleapis.com${path}${sep}key=${key}`;
  } else if (path.startsWith('/places/v1/')) {
    // Places API (New) — key goes in a header.
    url = `https://places.googleapis.com${path.replace('/places/v1', '/v1')}`;
    headers['X-Goog-Api-Key'] = key;
  } else if (path.startsWith('/routes/')) {
    // Routes API — key goes in a header.
    url = `https://routes.googleapis.com${path.replace('/routes', '')}`;
    headers['X-Goog-Api-Key'] = key;
  } else {
    // Fallback: treat as a legacy maps.googleapis.com call.
    const sep = path.includes('?') ? '&' : '?';
    url = `https://maps.googleapis.com${path}${sep}key=${key}`;
  }

  try {
    return await fetch(url, { signal: AbortSignal.timeout(15000), ...init, headers });
  } catch (e) {
    // A network error's message includes the URL — and legacy endpoints carry
    // the key in it. Never let that reach a response or a log.
    throw new Error(String((e as Error)?.message ?? e).split(key).join('<key>'));
  }
}
