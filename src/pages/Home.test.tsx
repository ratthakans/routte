import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';

vi.mock('@/hooks/useAutoLocation', () => ({ useAutoLocation: vi.fn() }));
vi.mock('@/hooks/useIdlePrefetch', () => ({ useIdlePrefetch: vi.fn() }));
vi.mock('@/lib/analytics', () => ({ track: vi.fn(), reportError: vi.fn() }));
vi.mock('@/lib/haptic', () => ({ haptic: vi.fn() }));
vi.mock('@/components/OnboardingTour', () => ({ default: () => null }));

import '@/i18n';
import Home from './Home';
import { useRouteStore } from '@/stores/useRouteStore';

afterEach(cleanup);

let sent: any = null;
const Capture = () => { sent = useLocation().state; return <p>generating</p>; };

const renderHome = () =>
  render(
    <MemoryRouter initialEntries={['/home']}>
      <Routes>
        <Route path="/home" element={<Home />} />
        <Route path="/generating" element={<Capture />} />
      </Routes>
    </MemoryRouter>,
  );

describe('Home — three questions, one button', () => {
  it('turns time, feeling and company into the engine brief', async () => {
    useRouteStore.setState({
      lastLocation: 'Chiang Mai, Thailand', timeBudget: 'half', feeling: null, socialMode: null,
      interests: ['art'], mood: null, energy: 3, currentRoute: null, savedRoutes: [],
    });
    renderHome();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: '2 hours' }));
    await user.click(screen.getByRole('button', { name: 'Night' }));
    await user.click(screen.getByRole('button', { name: 'Date' }));
    await user.click(screen.getByRole('button', { name: /make my routte/i }));

    expect(await screen.findByText('generating')).toBeInTheDocument();
    expect(sent).toMatchObject({
      location: 'Chiang Mai, Thailand',
      stops: 3,                          // two hours → three stops
      interests: ['nightlife', 'food'],  // the feeling overrides saved interests for this one
      daypart: 'night',
      companions: 'couple',
    });
  });

  it('with no feeling picked, the saved taste speaks for itself', async () => {
    useRouteStore.setState({
      lastLocation: 'Chiang Mai, Thailand', timeBudget: 'full', feeling: null, socialMode: null,
      interests: ['art', 'history'], mood: 'curious', currentRoute: null, savedRoutes: [],
    });
    renderHome();
    await userEvent.setup().click(screen.getByRole('button', { name: /make my routte/i }));
    await screen.findByText('generating');
    expect(sent).toMatchObject({ stops: 6, interests: ['art', 'history'], mood: 'curious' });
  });

  it('tapping a chosen feeling again clears it', async () => {
    useRouteStore.setState({ feeling: 'food', currentRoute: null, savedRoutes: [] });
    renderHome();
    const food = screen.getByRole('button', { name: 'Food' });
    expect(food).toHaveAttribute('aria-pressed', 'true');
    await userEvent.setup().click(food);
    expect(useRouteStore.getState().feeling).toBeNull();
  });
});

describe('Home — in your own words', () => {
  it('makes a Routte from what they typed, keeping the three answers', async () => {
    useRouteStore.setState({
      lastLocation: 'Chiang Mai, Thailand', timeBudget: 'short', feeling: null, socialMode: 'friends',
      interests: [], currentRoute: null, savedRoutes: [],
    });
    renderHome();
    const user = userEvent.setup();
    await user.type(screen.getByRole('textbox', { name: /in your own words/i }), 'somewhere quiet to read, then noodles');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('generating');
    expect(sent).toMatchObject({ brief: 'somewhere quiet to read, then noodles', stops: 3, companions: 'friends' });
  });
});
