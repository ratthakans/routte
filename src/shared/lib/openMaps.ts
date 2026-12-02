// Opening a place in Maps. The reason a plain window.open does not work here
// lives in src/lib/openExternal.ts — every external link in the app shares it.
import { openExternal } from '@/lib/openExternal';

/** A place, by id where we have one — the id is exact, a name search is not. */
export function openPlace(opts: { placeId?: string | null; name?: string | null; lat?: number | null; lng?: number | null }): void {
  const { name, lat, lng } = opts;
  // Only a Google place id means anything to Maps: Routte's own venues carry
  // 'db:<uuid>' (and discovered ones may be 'gp:<id>'), which fall back to
  // coordinates or the name.
  const raw = opts.placeId || null;
  const placeId = raw?.startsWith('gp:') ? raw.slice(3) : raw?.startsWith('db:') ? null : raw;
  let url: string | null = null;
  if (placeId) url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name || '')}&query_place_id=${placeId}`;
  else if (lat != null && lng != null) url = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  else if (name) url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}`;
  if (url) void openExternal(url);
}

/** Turn-by-turn to a destination. Coordinates win — a name can resolve elsewhere. */
export function navigateTo(opts: { lat?: number | null; lng?: number | null; label?: string }): void {
  const { lat, lng, label } = opts;
  let url: string | null = null;
  if (lat != null && lng != null) url = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  else if (label) url = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(label)}`;
  if (url) void openExternal(url);
}
