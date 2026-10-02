// Two ways the store leaked across accounts or rows. Sign-out left the last
// member's routes, wishlist, trip and prefs on the phone for whoever signed in
// next; and a generated route saved twice ("save for later", then finishing
// it) became two saved_routes rows, because its id was never a uuid.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const upsert = vi.fn();
vi.mock('@/lib/dbSync', () => ({
  dbUpsertSavedRoute: (...a: unknown[]) => upsert(...a),
  dbDeleteSavedRoute: vi.fn(),
  dbAddToBucket: vi.fn(),
  dbRemoveFromBucket: vi.fn(),
}));
vi.mock('@/lib/analytics', () => ({ track: vi.fn(), reportError: vi.fn() }));
vi.mock('@/lib/haptic', () => ({ haptic: vi.fn() }));
vi.mock('@/lib/interactions', () => ({ logPoiInteraction: vi.fn() }));

import { useRouteStore, savedIdOf } from './useRouteStore';
import type { GeneratedRoute, RouteStop } from '@/data/mockData';

const pristine = useRouteStore.getInitialState();
// Kept on purpose — they describe the phone, not the member (see MEMBER_DEFAULTS).
const DEVICE_LEVEL = new Set(['lastLocation', 'locationSource', 'voiceCues', 'previewOptOut']);

const stop = { id: 'p1', name: 'Aroma Café' } as unknown as RouteStop;
const route = (id = 'r_1700000000000'): GeneratedRoute =>
  ({ id, name: 'Old Town Slow', city: 'Chiang Mai', stops: [stop], transport: 'walk', daypart: 'morning' }) as unknown as GeneratedRoute;

beforeEach(() => {
  useRouteStore.setState(pristine, true);
  upsert.mockReset();
});

describe('resetForSignOut', () => {
  it('returns every persisted member field to its default and keeps the device ones', () => {
    // Everything the store writes to disk, set to something a member would have.
    useRouteStore.setState({
      ownerId: 'u1', userId: 'u1', profileLoaded: true,
      hasCompletedOnboarding: true, interests: ['food'], mood: 'slow', transport: 'bike',
      daypart: 'night', energy: 5, voiceCues: true, pace: 'packed', timeOfDay: 'night_owl',
      socialMode: 'couple', foodRole: 'foodie', discovery: 'hidden_gems', timeBudget: 'full',
      feeling: 'food', lastLocation: 'Lampang, Thailand', locationSource: 'manual', previewOptOut: true,
      savedRoutes: [{ ...route(), savedAt: '2026-10-01T00:00:00Z' }], wishlist: [stop], pickedPOIs: [stop],
      currentRoute: route(),
      activeTrip: { routeId: 'r_1', currentIndex: 2, visited: [0, 1], skipped: [], stopEvents: [], startedAt: 1 },
    });

    useRouteStore.getState().resetForSignOut();

    const after = useRouteStore.getState() as unknown as Record<string, unknown>;
    // Driven off the persist config, so a field added to it later is covered
    // without anyone remembering this test.
    const persisted = Object.keys(useRouteStore.persist.getOptions().partialize!(useRouteStore.getState()) as object);
    expect(persisted.length).toBeGreaterThan(15);
    for (const key of persisted) {
      if (DEVICE_LEVEL.has(key)) continue;
      expect(after[key], key).toEqual((pristine as unknown as Record<string, unknown>)[key]);
    }
    expect(after.userId).toBeNull();
    expect(after.pickedPOIs).toEqual([]);
    expect(after.profileLoaded).toBe(false);

    expect(after.lastLocation).toBe('Lampang, Thailand');
    expect(after.locationSource).toBe('manual');
    expect(after.voiceCues).toBe(true);
    expect(after.previewOptOut).toBe(true);
  });

  it('ignores a DB load that lands after sign-out', () => {
    useRouteStore.getState().resetForSignOut();
    useRouteStore.getState().hydrateFromDb({ savedRoutes: [{ ...route(), savedAt: 'x' }], wishlist: [stop], picks: [] });
    expect(useRouteStore.getState().savedRoutes).toEqual([]);
    expect(useRouteStore.getState().wishlist).toEqual([]);
  });
});

describe('saving the same generated route twice', () => {
  const ROW = '0b4c7f3e-1d2a-4c5b-9e8f-112233445566';

  it('updates the first row instead of inserting a second', async () => {
    useRouteStore.setState({ userId: 'u1', currentRoute: route() });
    upsert.mockResolvedValue(ROW);

    useRouteStore.getState().addSavedRoute(useRouteStore.getState().currentRoute!, false);
    await vi.waitFor(() => expect(savedIdOf(useRouteStore.getState().currentRoute!)).toBe(ROW));
    // The generated id stays — the streamed prose and the trip find it by that.
    expect(useRouteStore.getState().currentRoute!.id).toBe('r_1700000000000');

    // Finishing the trip saves the live route again.
    useRouteStore.getState().addSavedRoute(useRouteStore.getState().currentRoute!, true);
    await vi.waitFor(() => expect(upsert).toHaveBeenCalledTimes(2));
    expect(savedIdOf(upsert.mock.calls[1][1] as GeneratedRoute)).toBe(ROW);

    const saved = useRouteStore.getState().savedRoutes;
    expect(saved).toHaveLength(1);
    expect(saved[0].id).toBe(ROW);
    expect(saved[0].completedAt).toBeTruthy();
  });

  it('holds a second save until the first has its row id', async () => {
    useRouteStore.setState({ userId: 'u1', currentRoute: route() });
    let answer!: (id: string) => void;
    upsert.mockImplementationOnce(() => new Promise((r) => { answer = r; }));
    upsert.mockResolvedValue(ROW);

    const r = useRouteStore.getState().currentRoute!;
    useRouteStore.getState().addSavedRoute(r, false);
    useRouteStore.getState().addSavedRoute(r, true); // tapped before the first returned
    await vi.waitFor(() => expect(upsert).toHaveBeenCalledTimes(1));
    await new Promise((res) => setTimeout(res, 20));
    expect(upsert).toHaveBeenCalledTimes(1); // still waiting on the first

    answer(ROW);
    await vi.waitFor(() => expect(upsert).toHaveBeenCalledTimes(2));
    expect(savedIdOf(upsert.mock.calls[1][1] as GeneratedRoute)).toBe(ROW);
    await vi.waitFor(() => expect(useRouteStore.getState().savedRoutes.map((x) => x.id)).toEqual([ROW]));
  });
});
