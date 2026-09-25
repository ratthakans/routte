// Where Routte is open. "One city at a time": a city is live when its First
// 300 carry real local knowledge, and until then Routte says so instead of
// quietly serving Google results under the same promise.
//
// A constant for now; the recommended next step is a `cities` table (status,
// target, launch date) that the app, admin and routte.to all read.

export interface City { key: string; label: string; th: string }

export const LIVE_CITIES: City[] = [
  { key: 'chiang mai', label: 'Chiang Mai, Thailand', th: 'เชียงใหม่' },
];

export const COMING_CITIES: City[] = [
  { key: 'bangkok', label: 'Bangkok, Thailand', th: 'กรุงเทพฯ' },
  { key: 'phuket', label: 'Phuket, Thailand', th: 'ภูเก็ต' },
  { key: 'lampang', label: 'Lampang, Thailand', th: 'ลำปาง' },
];

/** True when the location (a label like "Chiang Mai, Thailand", or a GPS
 *  label in either language) is in a city Routte has opened. */
export const isLiveCity = (location: string | null | undefined): boolean => {
  const l = (location || '').toLowerCase();
  return LIVE_CITIES.some((c) => l.includes(c.key) || l.includes(c.th));
};

/** "Chiang Mai, Thailand" → "เชียงใหม่" for a Thai reader; other cities as given. */
export const cityDisplayName = (location: string | null | undefined, lang: string): string => {
  const first = (location || '').split(',')[0].trim();
  if (!lang.startsWith('th')) return first;
  const l = first.toLowerCase();
  const hit = [...LIVE_CITIES, ...COMING_CITIES].find((c) => l.includes(c.key));
  return hit ? hit.th : first;
};

// ── Sample catalogue ─────────────────────────────────────────────────────────
// While the First 300 are curated, Chiang Mai is shown through 300 fictional
// sample venues (city "Demo Chiang Mai") so members can see what Routte will
// be. Everything that reads the city keeps working because the sample city is
// just another location label; these helpers are how the app tells it apart,
// labels it, and gets back to the real city for anything in the real world
// (perks, Walk Mode, directions).

export const SAMPLE_LOCATION = 'Demo Chiang Mai, Thailand';

/** True for the sample catalogue's city label ("Demo Chiang Mai, …"). */
export const isSampleLocation = (location: string | null | undefined): boolean =>
  /^demo\s/i.test((location || '').trim());

/** The real place behind a location label: "Demo Chiang Mai, Thailand" → "Chiang Mai, Thailand". */
export const realLocation = (location: string | null | undefined): string =>
  (location || '').trim().replace(/^demo\s+/i, '');

// Where the open cities are, for one question only: is the traveller standing
// in the city they're planning? (See walkStart below.)
const CITY_CENTRES: Record<string, { lat: number; lng: number }> = {
  'chiang mai': { lat: 18.7883, lng: 98.9853 },
};

/**
 * A walking day should begin where the traveller is, not at the city's centre
 * point — a Routte built from the centre put the first stop 3.5 km away from
 * someone in Nimman. Resolves to their position when a recent GPS fix puts
 * them inside the city they asked for (within ~12 km of its centre), else null
 * — someone in Bangkok planning Chiang Mai must still get a Chiang Mai day.
 * Never prompts: it only reads a position the app is already allowed to read.
 */
export async function walkStart(location: string): Promise<{ lat: number; lng: number } | null> {
  const key = Object.keys(CITY_CENTRES).find((k) => realLocation(location).toLowerCase().includes(k));
  if (!key || typeof navigator === 'undefined' || !navigator.geolocation) return null;
  try {
    const perms = (navigator as any).permissions;
    if (perms?.query) {
      const st = await perms.query({ name: 'geolocation' });
      if (st?.state !== 'granted') return null;
    }
  } catch { /* no Permissions API: fall through, the options below never block long */ }
  const pos = await new Promise<GeolocationPosition | null>((resolve) => {
    const timer = setTimeout(() => resolve(null), 2500);
    navigator.geolocation.getCurrentPosition(
      (p) => { clearTimeout(timer); resolve(p); },
      () => { clearTimeout(timer); resolve(null); },
      { enableHighAccuracy: false, timeout: 2500, maximumAge: 10 * 60 * 1000 },
    );
  });
  if (!pos) return null;
  const c = CITY_CENTRES[key];
  const here = { lat: pos.coords.latitude, lng: pos.coords.longitude };
  const R = 6371000, toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(here.lat - c.lat), dLng = toRad(here.lng - c.lng);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(c.lat)) * Math.cos(toRad(here.lat)) * Math.sin(dLng / 2) ** 2;
  const metres = 2 * R * Math.asin(Math.sqrt(a));
  return metres <= 12000 ? here : null;
}
