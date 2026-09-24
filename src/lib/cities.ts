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
