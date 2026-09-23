import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { GeneratedRoute, RouteStop } from '@/data/mockData';
import {
  dbUpsertSavedRoute, dbDeleteSavedRoute,
  dbAddToBucket, dbRemoveFromBucket,
} from '@/lib/dbSync';
import { track } from '@/lib/analytics';
import { haptic } from '@/lib/haptic';
import { logPoiInteraction } from '@/lib/interactions';
import { newCoRoutteCode } from '@/lib/coRoutteCode';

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


interface RouteStore {
  // DB sync identity
  userId: string | null;
  setUserId: (id: string | null) => void;
  hydrateFromDb: (data: { savedRoutes: SavedRoute[]; wishlist: RouteStop[]; picks: RouteStop[] }) => void;

  currentRoute: GeneratedRoute | null;
  setCurrentRoute: (route: GeneratedRoute) => void;
  clearCurrentRoute: () => void;

  /** Live trip progress — see ActiveTripState. Null when no trip is running. */
  activeTrip: ActiveTripState | null;
  /** Resume if this route already has progress, otherwise start it at stop 1. */
  beginActiveTrip: (routeId: string) => ActiveTripState;
  saveActiveTrip: (patch: Partial<ActiveTripState>) => void;
  clearActiveTrip: () => void;

  /** Multi-day trip: days are generated lazily (Day 2 on demand, with Day 1's
   *  story as context). Persisted so tomorrow's "open Day 2" survives restarts. */
  trip: { city: string; totalDays: number; days: (GeneratedRoute | null)[]; createdAt: string } | null;
  startTrip: (city: string, totalDays: number) => void;
  setTripDay: (index: number, route: GeneratedRoute) => void;
  clearTrip: () => void;
  replaceStop: (stopId: string, newStop: RouteStop) => void;
  addStop: (stop: RouteStop, atIndex: number) => void;
  removeStop: (stopId: string) => void;

  lastLocation: string;
  setLastLocation: (location: string) => void;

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

  coRoutteCode: null | string;
  ensureCoRoutteCode: () => void;
  resetCoRoutteCode: () => void;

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


export const useRouteStore = create<RouteStore>()(
  persist(
    (set, get) => ({
      userId: null,
      setUserId: (userId) => set({ userId }),
      hydrateFromDb: ({ savedRoutes, wishlist, picks }) =>
        set((s) => ({
          // DB is source of truth once authenticated; merge local mock-POIs that lack uuid
          savedRoutes,
          wishlist: mergeUnique(wishlist, s.wishlist),
          pickedPOIs: mergeUnique(picks, s.pickedPOIs),
        })),

      currentRoute: null,
      setCurrentRoute: (route) => set({ currentRoute: route }),
      clearCurrentRoute: () => set({ currentRoute: null, activeTrip: null }),

      activeTrip: null,
      beginActiveTrip: (routeId) => {
        const prev = get().activeTrip;
        // A day is the unit here. Resuming into yesterday's half-finished walk
        // would be stranger than starting over, so stale progress is dropped.
        const fresh = prev && prev.routeId === routeId && Date.now() - prev.startedAt < 24 * 60 * 60 * 1000
          ? prev
          : { routeId, currentIndex: 0, visited: [], skipped: [], stopEvents: [], startedAt: Date.now() };
        set({ activeTrip: fresh });
        return fresh;
      },
      saveActiveTrip: (patch) =>
        set((s) => (s.activeTrip ? { activeTrip: { ...s.activeTrip, ...patch } } : s)),
      clearActiveTrip: () => set({ activeTrip: null }),

      trip: null,
      startTrip: (city, totalDays) => set({
        trip: { city, totalDays, days: Array(totalDays).fill(null), createdAt: new Date().toISOString() },
      }),
      setTripDay: (index, route) => set((s) => {
        if (!s.trip) return s;
        const days = [...s.trip.days];
        days[index] = route;
        return { trip: { ...s.trip, days } };
      }),
      clearTrip: () => set({ trip: null }),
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
      setLastLocation: (location) => set({ lastLocation: location }),

      hasCompletedOnboarding: false,
      setOnboardingComplete: () => set({ hasCompletedOnboarding: true }),

      interests: [],
      setInterests: (interests) => set({ interests }),

      mood: null,
      setMood: (mood) => set({ mood }),

      transport: 'walk',
      setTransport: (transport) => set({ transport }),

      daypart: 'morning',
      setDaypart: (daypart) => set({ daypart }),

      energy: 3,
      setEnergy: (energy) => set({ energy: Math.max(1, Math.min(5, energy)) }),

      voiceCues: false,
      setVoiceCues: (voiceCues) => set({ voiceCues }),

      pace: null,
      setPace: (pace) => set({ pace }),
      timeOfDay: null,
      setTimeOfDay: (timeOfDay) => set({ timeOfDay }),
      socialMode: null,
      setSocialMode: (socialMode) => set({ socialMode }),
      foodRole: null,
      setFoodRole: (foodRole) => set({ foodRole }),
      discovery: null,
      setDiscovery: (discovery) => set({ discovery }),

      timeBudget: 'half',
      setTimeBudget: (timeBudget) => set({ timeBudget }),
      feeling: null,
      setFeeling: (feeling) => set({ feeling }),

      savedRoutes: [],
      addSavedRoute: (r, completed) => {
        const uid = get().userId;
        const savedAt = new Date().toISOString();
        const completedAt = completed ? savedAt : undefined;
        // Optimistic local update
        set((s) => ({
          savedRoutes: [
            { ...r, savedAt, completedAt },
            ...s.savedRoutes.filter((x) => x.id !== r.id),
          ].slice(0, 50),
        }));
        if (uid) {
          dbUpsertSavedRoute(uid, r, completed).then((newId) => {
            if (newId && newId !== r.id) {
              // patch id in local state to match DB row
              set((s) => ({
                savedRoutes: s.savedRoutes.map((x) =>
                  x.savedAt === savedAt ? { ...x, id: newId } : x,
                ),
              }));
            }
          });
        }
      },
      removeSavedRoute: (id) => {
        const uid = get().userId;
        set((s) => ({ savedRoutes: s.savedRoutes.filter((x) => x.id !== id) }));
        if (uid) dbDeleteSavedRoute(id);
      },


      coRoutteCode: null,
      ensureCoRoutteCode: () =>
        set((s) => {
          if (s.coRoutteCode) return s;
          return { coRoutteCode: newCoRoutteCode() };
        }),
      resetCoRoutteCode: () => set({ coRoutteCode: null }),

      pickedPOIs: [],
      togglePick: (poi) => {
        const uid = get().userId;
        const exists = get().pickedPOIs.some((p) => p.id === poi.id);
        set((s) => ({
          pickedPOIs: exists
            ? s.pickedPOIs.filter((p) => p.id !== poi.id)
            : [...s.pickedPOIs, poi].slice(0, 8),
        }));
        if (uid) (exists ? dbRemoveFromBucket(uid, 'picks', poi.id) : dbAddToBucket(uid, 'picks', poi.id));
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

      wishlist: [],
      toggleWishlist: (poi) => {
        const uid = get().userId;
        const exists = get().wishlist.some((p) => p.id === poi.id);
        set((s) => ({
          wishlist: exists
            ? s.wishlist.filter((p) => p.id !== poi.id)
            : [poi, ...s.wishlist].slice(0, 100),
        }));
        if (uid) (exists ? dbRemoveFromBucket(uid, 'wishlist', poi.id) : dbAddToBucket(uid, 'wishlist', poi.id));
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
        savedRoutes: s.savedRoutes,
        wishlist: s.wishlist,
        coRoutteCode: s.coRoutteCode,
        trip: s.trip,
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
