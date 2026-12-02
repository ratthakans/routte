import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { GeneratedRoute, RouteStop } from '@/data/mockData';
import {
  dbUpsertSavedRoute, dbDeleteSavedRoute,
  dbAddToBucket, dbRemoveFromBucket,
} from '@/lib/dbSync';
import { track, reportError } from '@/lib/analytics';
import { haptic } from '@/lib/haptic';
import { logPoiInteraction } from '@/lib/interactions';

export type TransportMode = 'walk' | 'bike' | 'motorbike' | 'car';
export type Daypart = 'morning' | 'afternoon' | 'evening' | 'night';

// Lifestyle profile dimensions — feed into Routte for personalized stories
export type Pace = 'chill' | 'balanced' | 'packed';
export type TimeOfDay = 'early_bird' | 'daytime' | 'night_owl';
export type SocialMode = 'solo' | 'couple' | 'friends' | 'family';
export type FoodRole = 'foodie' | 'fuel' | 'mix';
export type Discovery = 'hidden_gems' | 'popular' | 'mix';

/** "I have" on Home — how much time, expressed to the engine as a stop count */
export type TimeBudget = 'short' | 'half' | 'full';
export const STOPS_FOR: Record<TimeBudget, number> = { short: 3, half: 4, full: 6 };

/** "I'm feeling" on Home */
export type Feeling = 'local' | 'slow' | 'food' | 'nature' | 'night' | 'surprise';

/**
 * What a feeling means to the engine. It overrides the saved interests for this
 * one Routte only — a person who onboarded as "art, history" can still want
 * noodles tonight without editing their profile.
 */
export const FEELING_BRIEF: Record<Feeling, {
  interests: string[]; mood: string; energy?: number; daypart?: Daypart; discovery?: Discovery;
}> = {
  local:    { interests: ['food', 'history'], mood: 'local', discovery: 'hidden_gems' },
  slow:     { interests: ['relaxation', 'art'], mood: 'slow', energy: 1 },
  food:     { interests: ['food'], mood: 'hungry' },
  nature:   { interests: ['nature'], mood: 'fresh' },
  night:    { interests: ['nightlife', 'food'], mood: 'night', daypart: 'night' },
  surprise: { interests: [], mood: 'surprise', discovery: 'hidden_gems' },
};

/** Pick a daypart from the current hour. AI uses this when user opts for auto. */
export const autoDaypart = (): Daypart => {
  const h = new Date().getHours();
  if (h < 11) return 'morning';
  if (h < 16) return 'afternoon';
  if (h < 19) return 'evening';
  return 'night';
};

/** Who chose `lastLocation`: the member (CityPicker) or a GPS fix. */
export type LocationSource = 'manual' | 'gps';

export interface SavedRoute extends GeneratedRoute {
  completedAt?: string;
  savedAt: string;
}

/**
 * Where someone is inside a trip they're actually walking.
 *
 * Persisted, because the failure it prevents is the worst one the app has: iOS
 * reclaims a backgrounded app freely, and a day out means twenty minutes in
 * Google Maps with Routte in the background. Without this, coming back means
 * the route is gone, the visited stops are gone, and the day starts at stop 1.
 */
export interface ActiveTripState {
  routeId: string;
  currentIndex: number;
  visited: number[];
  skipped: number[];
  stopEvents: unknown[];
  /** Epoch ms — the trip's own clock, so the recap's duration survives too. */
  startedAt: number;
}

// Pure: what a trip screen should open on. A day is the unit — resuming into
// yesterday's half-finished walk would be stranger than starting over, so
// stale progress is dropped. Kept outside the store so a component can call
// it during render without writing anything.
export const resumeOrFresh = (prev: ActiveTripState | null | undefined, routeId: string): ActiveTripState =>
  prev && prev.routeId === routeId && Date.now() - prev.startedAt < 24 * 60 * 60 * 1000
    ? prev
    : { routeId, currentIndex: 0, visited: [], skipped: [], stopEvents: [], startedAt: Date.now() };


interface RouteStore {
  // DB sync identity
  userId: string | null;
  setUserId: (id: string | null) => void;
  hydrateFromDb: (data: { savedRoutes: SavedRoute[]; wishlist: RouteStop[]; picks: RouteStop[] }) => void;
  /**
   * The account the persisted data below belongs to. Persisted, unlike userId,
   * so a different member signing in on this phone — even with no SIGNED_OUT
   * event in between (session expired while the app was closed) — is caught
   * and starts clean instead of inheriting someone else's day.
   */
  ownerId: string | null;
  /**
   * False until the signed-in member's `profiles` row has been read (or the
   * read failed). Not persisted. HomeGate waits on it so a returning member,
   * whose onboarding flag sign-out cleared, isn't bounced to /onboarding in
   * the moment before their profile says they already did it.
   */
  profileLoaded: boolean;
  /** Clear everything that belongs to the member; keep what belongs to the phone. */
  resetForSignOut: () => void;

  currentRoute: GeneratedRoute | null;
  setCurrentRoute: (route: GeneratedRoute) => void;
  clearCurrentRoute: () => void;

  /** Live trip progress — see ActiveTripState. Null when no trip is running. */
  activeTrip: ActiveTripState | null;
  /** Resume if this route already has progress, otherwise start it at stop 1. */
  beginActiveTrip: (routeId: string) => ActiveTripState;
  adoptActiveTrip: (trip: ActiveTripState) => void;
  saveActiveTrip: (patch: Partial<ActiveTripState>) => void;
  clearActiveTrip: () => void;

  replaceStop: (stopId: string, newStop: RouteStop) => void;
  addStop: (stop: RouteStop, atIndex: number) => void;
  removeStop: (stopId: string) => void;

  lastLocation: string;
  /** Pass `source` when a person or a GPS fix chose the city; omit for remaps. */
  setLastLocation: (location: string, source?: LocationSource) => void;
  /** Null until anything chose a city. 'manual' turns Home's auto-detect off. */
  locationSource: LocationSource | null;
  setLocationSource: (v: LocationSource) => void;
  /** The member turned the sample catalogue off and wants real places only. */
  previewOptOut: boolean;
  setPreviewOptOut: (v: boolean) => void;

  hasCompletedOnboarding: boolean;
  setOnboardingComplete: () => void;

  interests: string[];
  setInterests: (v: string[]) => void;

  mood: string | null;
  setMood: (v: string | null) => void;

  transport: TransportMode;
  setTransport: (v: TransportMode) => void;

  daypart: Daypart;
  setDaypart: (v: Daypart) => void;

  /** 1=chill, 3=balanced, 5=packed — used by Routte to pace the route */
  energy: number;
  setEnergy: (v: number) => void;

  /** Opt-in spoken arrival cues during Active Trip */
  voiceCues: boolean;
  setVoiceCues: (v: boolean) => void;

  // Lifestyle profile — optional, AI uses to tailor pacing and story tone
  pace: Pace | null;
  setPace: (v: Pace | null) => void;
  timeOfDay: TimeOfDay | null;
  setTimeOfDay: (v: TimeOfDay | null) => void;
  socialMode: SocialMode | null;
  setSocialMode: (v: SocialMode | null) => void;
  foodRole: FoodRole | null;
  setFoodRole: (v: FoodRole | null) => void;
  discovery: Discovery | null;
  setDiscovery: (v: Discovery | null) => void;

  /** Home's three questions — remembered so the next Routte starts where the last one did */
  timeBudget: TimeBudget;
  setTimeBudget: (v: TimeBudget) => void;
  feeling: Feeling | null;
  setFeeling: (v: Feeling | null) => void;

  savedRoutes: SavedRoute[];
  addSavedRoute: (r: GeneratedRoute, completed?: boolean) => void;
  removeSavedRoute: (id: string) => void;


  pickedPOIs: RouteStop[];
  togglePick: (poi: RouteStop) => void;
  clearPicks: () => void;

  wishlist: RouteStop[];
  toggleWishlist: (poi: RouteStop) => void;
  isWishlisted: (id: string) => boolean;


  streakDays: () => number;
}

// Merge DB-loaded items first, then any local items not present in DB (by id)
const mergeUnique = <T extends { id: string }>(primary: T[], local: T[]): T[] => {
  const ids = new Set(primary.map((p) => p.id));
  return [...primary, ...local.filter((l) => !ids.has(l.id))];
};

const dedupeById = <T extends { id: string }>(items: T[]): T[] =>
  items.filter((x, i, arr) => arr.findIndex((y) => y.id === x.id) === i);

/**
 * The saved_routes row a generated route was written to. Generated ids are
 * `r_<timestamp>`, not uuids, so without this every save inserted a new row:
 * "save for later" then "finish trip" left two copies of the same day. It sits
 * beside `id` rather than replacing it because the streamed prose and the
 * running trip both find the route by its generated id.
 */
export const savedIdOf = (r: GeneratedRoute): string | undefined =>
  (r as GeneratedRoute & { savedId?: string }).savedId;

// One upsert per generated route at a time: a second save made before the
// first returned would otherwise also go out without the row id, and insert.
const inflightSaves = new Map<string, Promise<string | undefined>>();

/**
 * Everything that belongs to the member rather than the phone, at its default.
 * The single list both the initial state and resetForSignOut read, so a field
 * added later can't be left out of the reset by accident.
 *
 * Deliberately not here (device-level, kept across sign-out): lastLocation and
 * locationSource — where the phone is, not who holds it; voiceCues — whether
 * this phone talks out loud; previewOptOut — a viewing choice about sample
 * places, which nobody's data is in, and which has no server copy to come back
 * from if it were wiped.
 */
const MEMBER_DEFAULTS = {
  ownerId: null as string | null,
  currentRoute: null as GeneratedRoute | null,
  activeTrip: null as ActiveTripState | null,
  hasCompletedOnboarding: false,
  interests: [] as string[],
  mood: null as string | null,
  transport: 'walk' as TransportMode,
  daypart: 'morning' as Daypart,
  energy: 3,
  pace: null as Pace | null,
  timeOfDay: null as TimeOfDay | null,
  socialMode: null as SocialMode | null,
  foodRole: null as FoodRole | null,
  discovery: null as Discovery | null,
  timeBudget: 'half' as TimeBudget,
  feeling: null as Feeling | null,
  savedRoutes: [] as SavedRoute[],
  pickedPOIs: [] as RouteStop[],
  wishlist: [] as RouteStop[],
};


export const useRouteStore = create<RouteStore>()(
  persist(
    (set, get) => ({
      ...MEMBER_DEFAULTS,

      userId: null,
      setUserId: (userId) => set({ userId }),
      hydrateFromDb: ({ savedRoutes, wishlist, picks }) =>
        set((s) => (s.userId ? {
          // DB is source of truth once authenticated; merge local mock-POIs that lack uuid
          savedRoutes,
          wishlist: mergeUnique(wishlist, s.wishlist),
          pickedPOIs: mergeUnique(picks, s.pickedPOIs),
        // Signed out while the load was in flight — the rows are not ours to show.
        } : s)),

      profileLoaded: false,
      resetForSignOut: () => {
        inflightSaves.clear();
        set({ ...MEMBER_DEFAULTS, userId: null, profileLoaded: false });
      },

      setCurrentRoute: (route) => set({ currentRoute: route }),
      clearCurrentRoute: () => set({ currentRoute: null, activeTrip: null }),

      beginActiveTrip: (routeId) => {
        const fresh = resumeOrFresh(get().activeTrip, routeId);
        set({ activeTrip: fresh });
        return fresh;
      },
      // The trip screen decides its starting state during render (a lazy
      // useState) and must not write the store there — it adopts the result
      // from an effect instead.
      adoptActiveTrip: (trip) => set({ activeTrip: trip }),
      saveActiveTrip: (patch) =>
        set((s) => (s.activeTrip ? { activeTrip: { ...s.activeTrip, ...patch } } : s)),
      clearActiveTrip: () => set({ activeTrip: null }),

      replaceStop: (stopId, newStop) =>
        set((s) => {
          if (!s.currentRoute) return s;
          const stops = s.currentRoute.stops.map((x) =>
            x.id === stopId ? { ...newStop, id: x.id, time: x.time } : x,
          );
          return { currentRoute: { ...s.currentRoute, stops } };
        }),
      addStop: (stop, atIndex) =>
        set((s) => {
          if (!s.currentRoute) return s;
          const stops = [...s.currentRoute.stops];
          const insertAt = Math.max(0, Math.min(atIndex, stops.length));
          const newId = stop.id || `stop_added_${Date.now()}`;
          stops.splice(insertAt, 0, { ...stop, id: newId });
          return { currentRoute: { ...s.currentRoute, stops } };
        }),
      removeStop: (stopId) =>
        set((s) => {
          if (!s.currentRoute) return s;
          const stops = s.currentRoute.stops.filter((x) => x.id !== stopId);
          return { currentRoute: { ...s.currentRoute, stops } };
        }),

      lastLocation: 'Chiang Mai, Thailand', // the launch city — GPS replaces it on first open
      setLastLocation: (location, source) =>
        set(source ? { lastLocation: location, locationSource: source } : { lastLocation: location }),
      locationSource: null,
      setLocationSource: (locationSource) => set({ locationSource }),
      previewOptOut: false,
      setPreviewOptOut: (previewOptOut) => set({ previewOptOut }),

      setOnboardingComplete: () => set({ hasCompletedOnboarding: true }),

      setInterests: (interests) => set({ interests }),

      setMood: (mood) => set({ mood }),

      setTransport: (transport) => set({ transport }),

      setDaypart: (daypart) => set({ daypart }),

      setEnergy: (energy) => set({ energy: Math.max(1, Math.min(5, energy)) }),

      voiceCues: false,
      setVoiceCues: (voiceCues) => set({ voiceCues }),

      setPace: (pace) => set({ pace }),
      setTimeOfDay: (timeOfDay) => set({ timeOfDay }),
      setSocialMode: (socialMode) => set({ socialMode }),
      setFoodRole: (foodRole) => set({ foodRole }),
      setDiscovery: (discovery) => set({ discovery }),

      setTimeBudget: (timeBudget) => set({ timeBudget }),
      setFeeling: (feeling) => set({ feeling }),

      addSavedRoute: (r, completed) => {
        const uid = get().userId;
        const savedAt = new Date().toISOString();
        const completedAt = completed ? savedAt : undefined;
        // Once a route has a row, its local copy is filed under the row id —
        // the same id the DB load uses — so a re-save replaces, never adds.
        const localId = savedIdOf(r) || r.id;
        // Optimistic local update
        set((s) => ({
          savedRoutes: [
            { ...r, id: localId, savedAt, completedAt },
            ...s.savedRoutes.filter((x) => x.id !== localId && x.id !== r.id),
          ].slice(0, 50),
        }));
        if (uid) {
          const prior = inflightSaves.get(r.id);
          const run = (prior ?? Promise.resolve(undefined))
            .catch(() => undefined)
            .then((priorId) => dbUpsertSavedRoute(uid, priorId ? { ...r, savedId: priorId } as GeneratedRoute : r, completed));
          inflightSaves.set(r.id, run);
          void run.then((newId) => {
            if (inflightSaves.get(r.id) === run) inflightSaves.delete(r.id);
            if (!newId || get().userId !== uid) return;
            set((s) => ({
              // patch id in local state to match DB row
              savedRoutes: dedupeById(s.savedRoutes.map((x) => (x.id === r.id ? { ...x, id: newId } : x))),
              // …and remember the row on the live route, so the next save of
              // this same day (finishing it, after "save for later") updates it.
              currentRoute: s.currentRoute && s.currentRoute.id === r.id && savedIdOf(s.currentRoute) !== newId
                ? ({ ...s.currentRoute, savedId: newId } as GeneratedRoute)
                : s.currentRoute,
            }));
          }, () => {
            if (inflightSaves.get(r.id) === run) inflightSaves.delete(r.id);
          });
        }
      },
      removeSavedRoute: (id) => {
        const uid = get().userId;
        set((s) => ({ savedRoutes: s.savedRoutes.filter((x) => x.id !== id) }));
        if (uid) dbDeleteSavedRoute(id);
      },



      togglePick: (poi) => {
        const uid = get().userId;
        const exists = get().pickedPOIs.some((p) => p.id === poi.id);
        set((s) => ({
          pickedPOIs: exists
            ? s.pickedPOIs.filter((p) => p.id !== poi.id)
            : [...s.pickedPOIs, poi].slice(0, 8),
        }));
        if (uid) {
          // Optimistic UI: the toggle already applied locally; a failed sync is reported, not thrown.
          (exists ? dbRemoveFromBucket(uid, 'picks', poi.id) : dbAddToBucket(uid, 'picks', poi.id))
            .catch((e) => reportError('store.picks_sync', e, { poi_id: poi.id }));
        }
        haptic('light');
        track(exists ? 'pick_removed' : 'pick_added', { poi_id: poi.id, name: poi.name });
        if (!exists) logPoiInteraction(poi as any, 'picked', (poi as any).city || get().lastLocation);
      },
      clearPicks: () => {
        const uid = get().userId;
        const ids = get().pickedPOIs.map((p) => p.id);
        set({ pickedPOIs: [] });
        if (uid) ids.forEach((id) => dbRemoveFromBucket(uid, 'picks', id));
      },

      toggleWishlist: (poi) => {
        const uid = get().userId;
        const exists = get().wishlist.some((p) => p.id === poi.id);
        set((s) => ({
          wishlist: exists
            ? s.wishlist.filter((p) => p.id !== poi.id)
            : [poi, ...s.wishlist].slice(0, 100),
        }));
        if (uid) {
          // Optimistic UI: the toggle already applied locally; a failed sync is reported, not thrown.
          (exists ? dbRemoveFromBucket(uid, 'wishlist', poi.id) : dbAddToBucket(uid, 'wishlist', poi.id))
            .catch((e) => reportError('store.wishlist_sync', e, { poi_id: poi.id }));
        }
        haptic('light');
        if (!exists) {
          track('wishlist_added', { poi_id: poi.id, name: poi.name });
          logPoiInteraction(poi as any, 'wishlisted', (poi as any).city || get().lastLocation);
        }
      },
      isWishlisted: (id) => get().wishlist.some((p) => p.id === id),


      streakDays: () => {
        const dates = get().savedRoutes
          .map((r) => r.completedAt)
          .filter(Boolean)
          .map((d) => new Date(d as string).toISOString().slice(0, 10));
        if (dates.length === 0) return 0;
        const dateSet = new Set(dates);
        const today = new Date();
        let streak = 0;
        for (let i = 0; i < 365; i++) {
          const d = new Date(today);
          d.setDate(today.getDate() - i);
          const key = d.toISOString().slice(0, 10);
          if (dateSet.has(key)) streak++;
          else if (i > 0) break;
        }
        return streak;
      },
    }),
    {
      name: 'routte-store',
      // Only persist user-meaningful prefs/state; skip session-only data
      partialize: (s) => ({
        ownerId: s.ownerId,
        locationSource: s.locationSource,
        hasCompletedOnboarding: s.hasCompletedOnboarding,
        interests: s.interests,
        mood: s.mood,
        transport: s.transport,
        daypart: s.daypart,
        energy: s.energy,
        voiceCues: s.voiceCues,
        pace: s.pace,
        timeOfDay: s.timeOfDay,
        socialMode: s.socialMode,
        foodRole: s.foodRole,
        discovery: s.discovery,
        timeBudget: s.timeBudget,
        feeling: s.feeling,
        lastLocation: s.lastLocation,
        previewOptOut: s.previewOptOut,
        savedRoutes: s.savedRoutes,
        wishlist: s.wishlist,
        // The day in progress. Excluding these was a silent data-loss bug: iOS
        // killing a backgrounded app threw away the whole generated route, and
        // both /route and /active-trip bounce to /home when it's missing.
        // `_writing` is a live flag for the prose still streaming in. Persisting
        // it true (app killed mid-generation) would shimmer forever on relaunch,
        // waiting on a stream that ended with the process.
        currentRoute: s.currentRoute ? { ...s.currentRoute, _writing: false } : null,
        activeTrip: s.activeTrip,
      }) as any,
    },
  ),
);
