import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { ExplorePOI, ExploreCategory } from '@/data/exploreData';
import { groupExplore } from '@/data/exploreData';
import { resolvePhotoUrl } from '@/lib/photoUrl';
import { trustLevelFor, trustWeight } from '@/lib/trustLevel';
import { primeSampleStories } from '@/lib/sampleStories';

interface POIRow {
  id: string;
  name: string;
  type: 'public' | 'commercial';
  category: string;
  city: string;
  lat: number;
  lng: number;
  description: string | null;
  photo_url: string | null;
  explore_category: ExploreCategory | null;
  mood: string | null;
  rating: number | null;
  reviews: number | null;
  highlights: string[] | null;
  opening_hours: string | null;
  dwell_minutes: number | null;
  crowd_level: 'Quiet' | 'Moderate' | 'Busy' | null;
  place_id: string | null;
  verified: boolean | null;
  best_time?: string[] | null;
  // Experience Object layers — present once the migration is applied
  story?: string | null;
  host_name?: string | null;
  host_role?: string | null;
  since_year?: number | null;
  moods?: string[] | null;
  // Plain facts for the facts card (no local story yet)
  district?: string | null;
  neighbourhood?: string | null;
  area?: string | null;
  price_range?: string | null;
}

const rowToExplorePOI = (r: POIRow): ExplorePOI => {
  const base: ExplorePOI = {
    id: r.id,
    name: r.name,
    city: r.city,
    time: '',
    category: r.category || 'Place',
    mood: r.mood || 'Curious',
    distance: '',
    rating: r.rating ? Number(r.rating) : 4.5,
    reviews: r.reviews ?? 0,
    description: r.description || '',
    highlights: r.highlights || [],
    openingHours: r.opening_hours || '',
    crowdLevel: (r.crowd_level || 'Moderate') as any,
    imageQuery: r.category?.toLowerCase() || 'place',
    photoUrl: resolvePhotoUrl(r.photo_url),
    lat: r.lat,
    lng: r.lng,
    type: r.type,
    placeId: r.place_id || undefined,
    exploreCategory: (r.explore_category || (r.type === 'commercial' ? 'food' : 'places')) as ExploreCategory,
    dwellMinutes: r.dwell_minutes || 50,
    verified: !!r.verified,
    story: r.story?.trim() || undefined,
    hostName: r.host_name || undefined,
    hostRole: r.host_role || undefined,
    sinceYear: typeof r.since_year === 'number' ? r.since_year : undefined,
    bestTime: r.best_time || [],
    moods: r.moods?.length ? r.moods : r.mood ? [r.mood] : [],
    // Facts only — Explore shows these (never the description) until a local tells the story.
    facts: {
      area: (r.neighbourhood || r.district || r.area || '').trim() || undefined,
      category: r.category || undefined,
      priceLevel: (r.price_range || '').trim() || undefined,
    },
  };
  base.trustLevel = trustLevelFor(base);
  return base;
};

interface DiscoverItem {
  id: string;
  name: string;
  lat: number;
  lng: number;
  rating: number;
  reviews: number;
  photoUrl?: string;
  address?: string;
  openingHours?: string;
  category: string;
  distanceMeters?: number;
}

const discoverToExplorePOI = (d: DiscoverItem, city: string, ec: ExploreCategory): ExplorePOI => {
  const base: ExplorePOI = {
    id: `gp:${d.id}`,
    name: d.name,
    city,
    time: '',
    category: d.category || (ec === 'food' ? 'Food' : ec === 'activities' ? 'Activity' : 'Place'),
    mood: 'Curious',
    distance: '',
    rating: d.rating || 4.5,
    reviews: d.reviews || 0,
    description: d.address || '',
    highlights: [],
    openingHours: d.openingHours || '',
    crowdLevel: 'Moderate' as any,
    imageQuery: (d.category || ec).toLowerCase(),
    photoUrl: resolvePhotoUrl(d.photoUrl),
    lat: d.lat,
    lng: d.lng,
    type: ec === 'food' ? 'commercial' : 'public',
    placeId: d.id,
    exploreCategory: ec,
    dwellMinutes: 50,
    distanceMeters: d.distanceMeters,
    verified: false,
    facts: { area: d.address?.trim() || undefined, category: d.category || undefined },
  };
  base.trustLevel = 'discovered';
  return base;
};

// Two different concerns previously conflated into one constant:
//  - LIVE_FILL_TRIGGER: below this many DB rows in a category, top up with a
//    live Google Places call (kept modest — no need to hit the API when the
//    DB already has a healthy list).
//  - DISPLAY_CAP: the ceiling on how many POIs the Explore grid can show per
//    category. Matches the underlying `pois` query's `.limit(200)` so a city
//    with real inventory scrolls all the way through instead of being cut at
//    an arbitrary 48.
const LIVE_FILL_TRIGGER = 24;
// How many to actually pull from Google when topping up — bigger than the
// trigger so a tab keeps auto-loading well past the first screen instead of
// stalling at ~24. discover-pois caps at 50/category.
const DISCOVER_LIMIT = 48;
const DISPLAY_CAP = 200;

export interface GroupedPOIs {
  places: ExplorePOI[];
  food: ExplorePOI[];
  activities: ExplorePOI[];
  total: number;
  loading: boolean;
  fromDb: boolean;
  /** The lookup failed. Distinct from a genuine zero result — callers must not
   *  render "no places here" when we simply could not ask. */
  failed: boolean;
  refetch?: () => void;
}

async function fetchDiscover(city: string, ec: ExploreCategory, near?: { lat: number; lng: number } | null): Promise<ExplorePOI[]> {
  try {
    const { data, error } = await supabase.functions.invoke('discover-pois', {
      body: { city, exploreCategory: ec, limit: DISCOVER_LIMIT, near: near || undefined },
    });
    if (error || !data?.items) return [];
    return (data.items as DiscoverItem[]).map((d) => discoverToExplorePOI(d, city, ec));
  } catch {
    return [];
  }
}

async function fetchCityTrends(city: string): Promise<Map<string, number>> {
  try {
    const { data } = await supabase.rpc('get_city_trends', { _city: city, _limit: 50 });
    const m = new Map<string, number>();
    (data || []).forEach((r: any) => {
      const score = (r.pick_count_30d || 0) * 3 + (r.wishlist_count_30d || 0) * 2 + (r.visit_count_30d || 0) * 4 + (r.view_count_30d || 0);
      m.set(r.poi_id, score);
    });
    return m;
  } catch {
    return new Map();
  }
}

function dedupeMerge(db: ExplorePOI[], live: ExplorePOI[]): ExplorePOI[] {
  const seen = new Set<string>();
  const out: ExplorePOI[] = [];
  for (const p of db) {
    const k = (p.placeId || p.name).toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(p);
  }
  for (const p of live) {
    const k = (p.placeId || p.name).toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(p);
  }
  return out;
}

const EMPTY_GROUPS = { places: [], food: [], activities: [], total: 0, fromDb: false };

export const usePOIs = (city: string, near?: { lat: number; lng: number } | null): GroupedPOIs => {
  const nearKey = near ? `${near.lat.toFixed(3)},${near.lng.toFixed(3)}` : '';
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['pois', city, nearKey],
    queryFn: async () => {
      const { data: rows, error: poisErr } = await supabase
        .from('pois')
        // '*' so the story columns arrive once they exist, without a missing
        // column failing the whole read before the migration is applied.
        .select('*')
        .eq('is_active', true)
        .ilike('city', `${city}%`)
        // A city's whole catalogue (the First 300, or the demo set) in one read.
        .limit(600);

      // The rows already carry source_data: seed the labelled sample stories from them.
      if (Array.isArray(rows)) primeSampleStories(rows as unknown as Array<Record<string, unknown>>);
      const dbItems: ExplorePOI[] = (rows as any as POIRow[] | null)?.map(rowToExplorePOI) || [];

      const dbGroups = {
        places: dbItems.filter((p) => p.exploreCategory === 'places'),
        food: dbItems.filter((p) => p.exploreCategory === 'food'),
        activities: dbItems.filter((p) => p.exploreCategory === 'activities'),
      };

      const [placesFill, foodFill, trends] = await Promise.all([
        // Explore shows Routte's own places only. Google used to top the lists
        // up when the catalogue was thin; the decision (2026-09) is that a thin
        // page that is honest beats a full one that is Google's.
        Promise.resolve([] as ExplorePOI[]),
        Promise.resolve([] as ExplorePOI[]),
        fetchCityTrends(city),
      ]);

      // Smart rank: trust > local knowledge > trend > rating. A paid tier used
      // to sit second in this list; nothing a venue can buy is in it now.
      const rank = (p: ExplorePOI) => {
        const trustKey = p.id?.startsWith('gp:') ? `gp:${p.placeId}` : `db:${p.id}`;
        p.trendScore = trends.get(trustKey) || trends.get(p.id) || 0;
        const t = trustWeight[p.trustLevel || 'discovered'];
        const knows = (p.story ? 1 : 0) + (p.hostName ? 1 : 0);
        return t * 10000 + knows * 1000 + Math.min(p.trendScore, 99) * 10 + (p.rating || 0);
      };
      const sortSmart = (arr: ExplorePOI[]) => [...arr].sort((a, b) => rank(b) - rank(a));

      const merged = {
        places: sortSmart(dedupeMerge(dbGroups.places, placesFill)).slice(0, DISPLAY_CAP),
        food: sortSmart(dedupeMerge(dbGroups.food, foodFill)).slice(0, DISPLAY_CAP),
        activities: sortSmart(dbGroups.activities).slice(0, DISPLAY_CAP),
      };

      const total = merged.places.length + merged.food.length + merged.activities.length;
      const fromDb = dbItems.length > 0;

      // Never substitute invented venues for a failed lookup. The mock set is
      // decorated with the same trust badges as real results, so an outage used
      // to read as a normal Explore page — a member could heart a fabricated
      // cafe, walk to it, and find nothing there. Only fall back in dev, and
      // only when the query genuinely succeeded and returned nothing.
      if (total === 0) {
        if (poisErr) return { ...EMPTY_GROUPS, failed: true };
        if (import.meta.env.DEV) {
          const mock = groupExplore(city);
          const decorate = (arr: ExplorePOI[]) =>
            arr.map((p) => ({ ...p, trustLevel: trustLevelFor(p) }));
          return {
            places: decorate(mock.places).slice(0, DISPLAY_CAP),
            food: decorate(mock.food).slice(0, DISPLAY_CAP),
            activities: decorate(mock.activities).slice(0, DISPLAY_CAP),
            total: mock.places.length + mock.food.length + mock.activities.length,
            fromDb: false,
            failed: false,
          };
        }
      }

      return { ...merged, total, fromDb, failed: false };
    },
    staleTime: 30 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
  });

  return {
    places: data?.places || [],
    food: data?.food || [],
    activities: data?.activities || [],
    total: data?.total || 0,
    loading: isLoading,
    fromDb: data?.fromDb || false,
    // Either the query threw, or it returned but the underlying read failed.
    failed: isError || data?.failed || false,
    refetch,
  };
};
