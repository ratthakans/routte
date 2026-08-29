// Trip resume is the largest behavioural change in builds 20–28 and the one
// with the most ways to be quietly wrong: a stale index blanks the screen, a
// reset clock reports a six-hour day as two minutes, and resuming yesterday's
// abandoned walk is stranger than starting over. None of that shows up in a
// type-check.
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { useRouteStore } from './useRouteStore';

const DAY = 24 * 60 * 60 * 1000;

const reset = () => useRouteStore.setState({ activeTrip: null, currentRoute: null });

beforeEach(reset);
afterEach(() => vi.useRealTimers());

describe('beginActiveTrip', () => {
  it('starts a fresh trip at the first stop', () => {
    const t = useRouteStore.getState().beginActiveTrip('route-1');
    expect(t.routeId).toBe('route-1');
    expect(t.currentIndex).toBe(0);
    expect(t.visited).toEqual([]);
    expect(t.stopEvents).toEqual([]);
  });

  it('resumes the same route instead of restarting it', () => {
    useRouteStore.getState().beginActiveTrip('route-1');
    useRouteStore.getState().saveActiveTrip({ currentIndex: 3, visited: [0, 1, 2] });

    // What a relaunch does: the component mounts again and asks for the trip.
    const resumed = useRouteStore.getState().beginActiveTrip('route-1');
    expect(resumed.currentIndex).toBe(3);
    expect(resumed.visited).toEqual([0, 1, 2]);
  });

  it('starts over when a different route is opened', () => {
    useRouteStore.getState().beginActiveTrip('route-1');
    useRouteStore.getState().saveActiveTrip({ currentIndex: 3 });

    const other = useRouteStore.getState().beginActiveTrip('route-2');
    expect(other.currentIndex).toBe(0);
    expect(other.routeId).toBe('route-2');
  });

  it('drops progress older than a day', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-08-01T09:00:00Z'));
    useRouteStore.getState().beginActiveTrip('route-1');
    useRouteStore.getState().saveActiveTrip({ currentIndex: 4 });

    // Same route, opened the next morning. Resuming into yesterday's
    // half-finished walk would be stranger than starting again.
    vi.setSystemTime(new Date('2026-08-01T09:00:00Z').getTime() + DAY + 1000);
    expect(useRouteStore.getState().beginActiveTrip('route-1').currentIndex).toBe(0);
  });

  it('keeps progress inside the same day', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-08-01T09:00:00Z'));
    useRouteStore.getState().beginActiveTrip('route-1');
    useRouteStore.getState().saveActiveTrip({ currentIndex: 4 });

    vi.setSystemTime(new Date('2026-08-01T09:00:00Z').getTime() + 6 * 60 * 60 * 1000);
    expect(useRouteStore.getState().beginActiveTrip('route-1').currentIndex).toBe(4);
  });

  it('holds the trip clock across a relaunch, so the recap reports the real day', () => {
    vi.useFakeTimers();
    const started = new Date('2026-08-01T09:00:00Z').getTime();
    vi.setSystemTime(started);
    useRouteStore.getState().beginActiveTrip('route-1');

    vi.setSystemTime(started + 6 * 60 * 60 * 1000);
    // startedAt is what EndTrip subtracts from — if resuming reset it, a day
    // out would be recapped as however long since the app was reopened.
    expect(useRouteStore.getState().beginActiveTrip('route-1').startedAt).toBe(started);
  });
});

describe('clearing', () => {
  it('clearActiveTrip ends the trip', () => {
    useRouteStore.getState().beginActiveTrip('route-1');
    useRouteStore.getState().clearActiveTrip();
    expect(useRouteStore.getState().activeTrip).toBeNull();
  });

  it('clearCurrentRoute ends it too', () => {
    // Otherwise "Start This ROUTTE" on a new day resumes a finished one.
    useRouteStore.getState().beginActiveTrip('route-1');
    useRouteStore.getState().clearCurrentRoute();
    expect(useRouteStore.getState().activeTrip).toBeNull();
  });

  it('saveActiveTrip does nothing once the trip is over', () => {
    useRouteStore.getState().clearActiveTrip();
    useRouteStore.getState().saveActiveTrip({ currentIndex: 9 });
    expect(useRouteStore.getState().activeTrip).toBeNull();
  });
});
