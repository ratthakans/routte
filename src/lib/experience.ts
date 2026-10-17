// The seven layers that turn a POI (a pin on a map) into an Experience Object
// (a reason to go). Google knows where a place is; Routte has to know why to
// go, when, with whom, what it feels like, who is behind it and where next.
// The admin's "First 300" board is measured against these.

export const LAYERS = ['place', 'story', 'people', 'moment', 'feeling', 'context', 'connection'] as const;
export type Layer = typeof LAYERS[number];
export const LAYER_COUNT = LAYERS.length;

type PoiLike = {
  name?: string | null;
  lat?: number | null;
  lng?: number | null;
  opening_hours?: string | null;
  story?: string | null;
  host_name?: string | null;
  best_time?: string[] | null;
  best_moment?: string | null;
  good_for?: string[] | null;
  moods?: string[] | null;
  mood?: string | null;
  suggested_for?: string[] | null;
  pairs_with?: string[] | null;
};

const filled = (s?: string | null) => typeof s === 'string' && s.trim().length > 0;
const some = (a?: unknown[] | null) => Array.isArray(a) && a.length > 0;

export function layersOf(p: PoiLike): Record<Layer, boolean> {
  return {
    place: filled(p.name) && typeof p.lat === 'number' && typeof p.lng === 'number' && p.lat !== 0 && filled(p.opening_hours),
    story: filled(p.story),
    people: filled(p.host_name),
    moment: some(p.best_time) || filled(p.best_moment),
    feeling: some(p.moods) || filled(p.mood),
    context: some(p.suggested_for) || some(p.good_for),
    connection: some(p.pairs_with),
  };
}

export const layerCount = (p: PoiLike) => Object.values(layersOf(p)).filter(Boolean).length;

/** A POI is ready to route on once it knows where, why and when. */
export const isRouteReady = (p: PoiLike) => {
  const l = layersOf(p);
  return l.place && l.story && l.moment;
};

/** Whether the rows came from a database that has the Experience Object columns yet. */
export const hasExperienceColumns = (rows: object[]) => rows.some((r) => 'story' in r);

// Shared vocabularies — the merchant app, the admin editor and the
// structure-story function all speak these exact words.
export const EXPERIENCE_MOODS = ['cozy', 'lively', 'quiet', 'romantic', 'nostalgic', 'creative', 'local', 'green', 'spiritual', 'late-night'] as const;
export const BEST_TIMES = ['early morning', 'morning', 'lunch', 'afternoon', 'golden hour', 'evening', 'late night'] as const;
export const SUGGESTED_FOR = ['solo', 'couple', 'friends', 'family'] as const;

// Experience v2 — what a curator brings back from standing there.
/** Occasions a place is good for. The engine matches these to "I'm with" and own-words requests. */
export const GOOD_FOR = ['first-date', 'working', 'reading', 'rainy-day', 'with-kids', 'solo', 'group', 'sunset', 'late-night', 'slow-morning'] as const;
export const NOISE = ['quiet', 'chatty', 'lively'] as const;

/**
 * Does anything a local actually said stand behind this stop? Only then may
 * the app show descriptive text about the place. Without it, the engine's
 * description, highlights and activity are the model's own imagery ("brick
 * darker than skin") — shown right under "Routte makes no claims about this
 * place", they contradicted it.
 */
export const hasLocalKnowledge = (s: {
  story?: string | null; hostName?: string | null; insiderTip?: string | null;
  orderThis?: string | null; bestMoment?: string | null; live?: unknown[] | null;
}): boolean => !!(s.story || s.hostName || s.insiderTip || s.orderThis || s.bestMoment || (s.live && s.live.length));

/** Where a stop's descriptive text came from (generate-route `textOrigin`). */
export type TextOrigin = 'local' | 'interim';

/**
 * May the app show this stop's description, highlights and activity? Only
 * when a local stands behind them. "Every word describing a place comes from
 * a local; if there's no local story Routte stays silent." An interim stop
 * (textOrigin 'interim') never shows prose — not even what an old cached
 * route still carries — only its facts card (see placeFacts / FactsCard).
 *
 * Interim stops are never local knowledge: anything that ranks, rewards or
 * badges a place must keep using hasLocalKnowledge / the story fields.
 */
export const placeText = (s: Parameters<typeof hasLocalKnowledge>[0] & {
  textOrigin?: TextOrigin | string | null;
}): { show: boolean; interim: boolean } => {
  const interim = s.textOrigin === 'interim';
  return { show: !interim && hasLocalKnowledge(s), interim };
};

/** Plain facts about a place — no prose. generate-route sends these on interim stops. */
export interface PlaceFacts {
  area?: string;
  /** the place's weekly hours as the server has them ("Tue-Sun 09:00-17:00") — the app works out today's line */
  hours?: string;
  /** today's line; computed on the device from `hours`. Old routes carried it frozen from the server. */
  hoursToday?: string;
  category?: string;
  priceLevel?: string;
}

const fact = (v: unknown, max = 80): string | undefined =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined;

const DAYS_EN = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DOW3: Record<string, number> = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
const TIME_RANGE = /(\d{1,2})[:.](\d{2})\s*[-–—]\s*(\d{1,2})[:.](\d{2})/g;

/** "Tue-Sun", "Mon, Wed", "Daily" → the days they cover; null when it isn't a day list. */
function dayList(raw: string): Set<number> | null {
  const txt = raw.trim().toLowerCase().replace(/:$/, '').trim();
  if (/^(daily|every\s*day)$/.test(txt)) return new Set([0, 1, 2, 3, 4, 5, 6]);
  const out = new Set<number>();
  for (const chunk of txt.split(/\s*,\s*/)) {
    const m = chunk.match(/^([a-z]{3})[a-z]*\.?(?:\s*[-–]\s*([a-z]{3})[a-z]*\.?)?$/);
    const a = m ? DOW3[m[1]] : undefined;
    const b = m ? (m[2] ? DOW3[m[2]] : a) : undefined;
    if (a == null || b == null) return null;
    for (let i = a; ; i = (i + 1) % 7) { out.add(i); if (i === b) break; }
  }
  return out.size ? out : null;
}

/**
 * Today's line out of an opening-hours string, for today in Bangkok:
 * - Google's weekday text ("Monday: 9 AM – 5 PM; Tuesday: …") → today's entry;
 * - the catalogue's day ranges ("Tue-Sun 09:00-17:00", "Mon-Fri 08:00-17:00;
 *   Sat 09:00-12:00") → today's times ("09:00–17:00");
 * - anything else ("07:00 – 17:00", "Open 24 hours") is used as it is.
 * undefined when the string covers days but not today (closed today) or is empty.
 */
export function hoursToday(raw?: string | null, now: Date = new Date()): string | undefined {
  const s = fact(raw, 400);
  if (!s) return undefined;
  const parts = s.split(/\s*(?:;|\n|\|)\s*/).filter(Boolean);
  const dayIdx = new Date(now.getTime() + 7 * 3600_000).getUTCDay();
  const today = DAYS_EN[dayIdx];
  const hit = parts.find((p) => p.toLowerCase().startsWith(today));
  if (hit) return fact(hit.slice(today.length).replace(/^\s*:\s*/, ''));
  // Weekday text without today in it says nothing reliable about today.
  if (parts.some((p) => DAYS_EN.some((d) => p.toLowerCase().startsWith(d)))) return undefined;
  if (/24\s*\/?\s*7|24\s*hours?|always\s+open|open\s+24/i.test(s)) return fact(s);
  // Catalogue day ranges.
  let dayed = false;
  const times: string[] = [];
  for (const p of parts) {
    const ranges = [...p.matchAll(TIME_RANGE)];
    if (!ranges.length) continue;
    const head = p.slice(0, ranges[0].index).trim();
    const days = head ? dayList(head) : null;
    if (head && !days) continue;
    if (days) dayed = true;
    if (days && !days.has(dayIdx)) continue;
    for (const r of ranges) times.push(`${r[1].padStart(2, '0')}:${r[2]}–${r[3].padStart(2, '0')}:${r[4]}`);
  }
  if (dayed) return times.length ? fact(times.join(', ')) : undefined;
  return fact(s);
}

/** Only the known fact fields, trimmed — anything else in a payload is dropped. */
export function cleanFacts(f: unknown): PlaceFacts | undefined {
  if (!f || typeof f !== 'object') return undefined;
  const r = f as Record<string, unknown>;
  const out: PlaceFacts = {};
  const area = fact(r.area); if (area) out.area = area;
  const weekly = fact(r.hours, 400); if (weekly) out.hours = weekly;
  const hours = fact(r.hoursToday); if (hours) out.hoursToday = hours;
  const category = fact(r.category, 60); if (category) out.category = category;
  const price = fact(r.priceLevel, 20); if (price) out.priceLevel = price;
  return Object.keys(out).length ? out : undefined;
}

/**
 * The facts card for a stop: the server's facts when it sent them, else what
 * the stop itself already knows (category, hours) — enough for an old cached
 * interim route.
 */
export function placeFacts(s: {
  facts?: unknown; category?: string | null; openingHours?: string | null;
}, now: Date = new Date()): PlaceFacts {
  const f = cleanFacts(s.facts) ?? {};
  // Today's line is worked out here, on the day it's read: a cached or saved
  // route is opened on other days than the one it was made. A frozen
  // `hoursToday` (older routes) is only the last resort.
  const weekly = f.hours ?? fact(s.openingHours, 400);
  return {
    ...f,
    category: f.category ?? fact(s.category, 60),
    hoursToday: weekly ? hoursToday(weekly, now) : f.hoursToday,
  };
}
