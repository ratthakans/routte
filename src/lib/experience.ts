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
 * May the app show this stop's description, highlights and activity, and if
 * so, must it be labelled as preliminary? Local knowledge shows as before. An
 * interim writeup — written from facts only, until a local's story replaces
 * it — shows too, but always with the "preliminary" label. A stop with
 * neither (including old cached routes without `textOrigin`) shows nothing.
 *
 * Interim text is never local knowledge: anything that ranks, rewards or
 * badges a place must keep using hasLocalKnowledge / the story fields.
 */
export const placeText = (s: Parameters<typeof hasLocalKnowledge>[0] & {
  textOrigin?: TextOrigin | string | null;
}): { show: boolean; interim: boolean } => {
  const interim = s.textOrigin === 'interim';
  return { show: interim || hasLocalKnowledge(s), interim };
};
