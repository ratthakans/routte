// Two regressions this screen shipped, both invisible to a type-check.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, cleanup, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Everything this page reaches for that needs a network or a native bridge.
const invokeFn = vi.fn();
vi.mock('@/lib/invokeFn', () => ({ invokeFn: (...a: unknown[]) => invokeFn(...a) }));
vi.mock('@/lib/analytics', () => ({ track: vi.fn(), reportError: vi.fn() }));
vi.mock('@/lib/haptic', () => ({ haptic: vi.fn() }));
vi.mock('@/lib/share', () => ({ shareContent: vi.fn() }));
vi.mock('@/lib/shareRoute', () => ({ createRouteShareLink: vi.fn() }));
const logPoiInteraction = vi.fn();
vi.mock('@/lib/interactions', () => ({ logPoiInteraction: (...a: unknown[]) => logPoiInteraction(...a) }));
vi.mock('@/hooks/useRouteSocialProof', () => ({ useRouteSocialProof: () => ({ data: null }) }));
vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), message: vi.fn() }),
}));

import '@/i18n';
import RouteView from './RouteView';
import { useRouteStore } from '@/stores/useRouteStore';
import type { GeneratedRoute, RouteStop } from '@/data/mockData';

const stop = (id: string, name: string): RouteStop =>
  ({
    id, name, time: '09:00', category: 'cafe', mood: 'calm', distance: '1 km',
    rating: 4.5, reviews: 10, description: '', highlights: [], openingHours: '',
    crowdLevel: 'Quiet', imageQuery: 'cafe', lat: 18.3, lng: 99.5,
  }) as unknown as RouteStop;

const route = (stops: RouteStop[]): GeneratedRoute =>
  ({
    id: 'r1', name: 'A Day In Lampang', city: 'Lampang', totalDistance: '3 km',
    stops, center: { lat: 18.3, lng: 99.5 }, transport: 'walk', daypart: 'morning',
  }) as unknown as GeneratedRoute;

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/route']}>
        <RouteView />
      </MemoryRouter>
    </QueryClientProvider>,
  );

beforeEach(() => {
  invokeFn.mockReset();
  useRouteStore.setState({ currentRoute: route([stop('a', 'Alpha'), stop('b', 'Bravo'), stop('c', 'Charlie'), stop('d', 'Delta')]) });
});
afterEach(cleanup);

describe('RouteView', () => {
  it('survives the route being cleared while it is on screen', async () => {
    // The redirect used to sit above the hooks, so losing the route mid-mount
    // changed how many hooks ran — React throws on that, it does not navigate.
    const { rerender } = renderPage();
    expect(screen.getByText(/Alpha/)).toBeInTheDocument();

    useRouteStore.setState({ currentRoute: null });
    expect(() =>
      rerender(
        <QueryClientProvider client={new QueryClient()}>
          <MemoryRouter initialEntries={['/route']}><RouteView /></MemoryRouter>
        </QueryClientProvider>,
      ),
    ).not.toThrow();
  });

  it('does not let a slow recompute resurrect a stop removed after it', async () => {
    // Remove two stops quickly. The first request answers last, and its reply
    // describes the list as it was before the second removal — applying it put
    // the second stop back on screen.
    const resolvers: Array<() => void> = [];
    invokeFn.mockImplementation((_name: string, opts: { body: { stops: RouteStop[] } }) => {
      const sent = opts.body.stops;
      return new Promise((res) => {
        resolvers.push(() => res({ stops: sent.map((s) => ({ ...s })), totalDistance: '2 km' }));
      });
    });

    renderPage();
    const user = userEvent.setup();
    const removes = () => screen.getAllByRole('button', { name: /remove stop/i });

    await user.click(removes()[3]); // Delta
    await waitFor(() => expect(screen.queryByText(/Delta/)).not.toBeInTheDocument());
    await user.click(removes()[2]); // Charlie
    await waitFor(() => expect(screen.queryByText(/Charlie/)).not.toBeInTheDocument());

    expect(resolvers).toHaveLength(2);
    await act(async () => {
      resolvers[1]();          // newest wins
      resolvers[0]();          // stale reply lands afterwards
    });
    await waitFor(() => expect(screen.getByText(/Bravo/)).toBeInTheDocument());

    expect(screen.queryByText(/Charlie/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Delta/)).not.toBeInTheDocument();
  });

  it('keeps writing that streamed in while a recompute was out', async () => {
    // The recompute used to write back the route as it was when the edit
    // started. Prose that landed in between was overwritten — the words gone
    // and the shimmer (_writing) left on for good.
    let answer!: () => void;
    invokeFn.mockImplementation((_name: string, opts: { body: { stops: RouteStop[] } }) => {
      const sent = opts.body.stops;
      return new Promise((res) => {
        answer = () => res({ stops: sent.map((s, i) => ({ ...s, time: `1${i}:00`, distance: `${i} km` })), totalDistance: '4 km' });
      });
    });
    useRouteStore.setState({
      currentRoute: { ...route([stop('a', 'Alpha'), stop('b', 'Bravo'), stop('c', 'Charlie'), stop('d', 'Delta')]), _writing: true } as GeneratedRoute,
    });

    renderPage();
    const user = userEvent.setup();
    await user.click(screen.getAllByRole('button', { name: /remove stop/i })[3]); // Delta
    await waitFor(() => expect(invokeFn).toHaveBeenCalledTimes(1));

    // The writing arrives (what Generating's applyProse does) while it's out.
    act(() => {
      const cur = useRouteStore.getState().currentRoute!;
      useRouteStore.getState().setCurrentRoute({
        ...cur,
        name: 'Lanna Mornings',
        _writing: false,
        stops: cur.stops.map((s) => (s.id === 'b' ? { ...s, why: 'Brewed the old way since 1972.' } : s)),
      } as GeneratedRoute);
    });
    await act(async () => { answer(); });

    const after = useRouteStore.getState().currentRoute!;
    expect(after.name).toBe('Lanna Mornings');
    expect((after as GeneratedRoute & { _writing?: boolean })._writing).toBe(false);
    expect((after.stops.find((s) => s.id === 'b') as RouteStop & { why?: string }).why).toBe('Brewed the old way since 1972.');
    // …and the recompute still did its job.
    expect(after.stops.map((s) => s.id)).toEqual(['a', 'b', 'c']);
    expect(after.stops[1].time).toBe('11:00');
    expect(after.totalDistance).toBe('4 km');
  });

  it('shows why each stop was picked', () => {
    useRouteStore.setState({
      currentRoute: route([{ ...stop('a', 'Alpha'), why: 'Family recipe since 1989. Best before 2 PM.' } as RouteStop, stop('b', 'Bravo')]),
    });
    renderPage();
    expect(screen.getByText('Family recipe since 1989. Best before 2 PM.')).toBeInTheDocument();
    // A stop with nothing to say shows no empty "why" label.
    expect(screen.getAllByText('Why Routte picked this')).toHaveLength(1);
  });

  it('Start asks how you are getting around, then sets off with that mode', async () => {
    logPoiInteraction.mockReset();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/route']}>
          <Routes>
            <Route path="/route" element={<RouteView />} />
            <Route path="/active-trip" element={<p>on the trip</p>} />
            <Route path="/walk" element={<p>walk mode</p>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const user = userEvent.setup();
    await user.click(screen.getAllByRole('button', { name: /start/i })[0]);
    expect(await screen.findByRole('dialog', { name: 'How are you getting around?' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /bicycle/i }));
    expect(await screen.findByText('on the trip')).toBeInTheDocument();
    expect(useRouteStore.getState().currentRoute?.transport).toBe('bike');
    // Each stop counts as "added to a Routte" for its venue — once, on setting off.
    expect(logPoiInteraction.mock.calls.filter((c) => c[1] === 'routed')).toHaveLength(4);
  });

  it('Walk Mode from the Start sheet leaves the route untouched', async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/route']}>
          <Routes>
            <Route path="/route" element={<RouteView />} />
            <Route path="/walk" element={<p>walk mode</p>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const before = useRouteStore.getState().currentRoute;
    const user = userEvent.setup();
    await user.click(screen.getAllByRole('button', { name: /start/i })[0]);
    await user.click(await screen.findByRole('button', { name: /walk mode/i }));
    expect(await screen.findByText('walk mode')).toBeInTheDocument();
    expect(useRouteStore.getState().currentRoute).toBe(before);
  });
});
