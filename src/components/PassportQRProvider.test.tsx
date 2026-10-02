// The QR is the app's one irreplaceable feature and it used to be three taps
// deep, unreachable entirely from the trip screens. These lock in the reach.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
// The real locales, so a renamed or missing key fails here rather than shipping
// as a raw `nav.qr` on the button people are meant to find in a hurry.
import '@/i18n';

const issueToken = vi.fn();
vi.mock('@/lib/passport', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  issueToken: (...a: unknown[]) => issueToken(...a),
  getTier: vi.fn(async () => 'pro'),
}));
vi.mock('@/lib/analytics', () => ({ track: vi.fn(), reportError: vi.fn() }));
vi.mock('@/lib/haptic', () => ({ haptic: vi.fn() }));
// The signed-in member, and the auth listener the provider registers — so a
// test can play a sign-out / different sign-in at it.
const auth = vi.hoisted(() => ({
  user: { id: 'u1', email: 'ratt@example.com' } as { id: string; email: string } | null,
  displayName: 'Ratt',
  listeners: [] as Array<(e: string, s: { user: { id: string } } | null) => void>,
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      getUser: vi.fn(async () => ({ data: { user: auth.user } })),
      onAuthStateChange: (cb: (e: string, s: { user: { id: string } } | null) => void) => {
        auth.listeners.push(cb);
        return { data: { subscription: { unsubscribe: () => { auth.listeners.splice(auth.listeners.indexOf(cb), 1); } } } };
      },
    },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { display_name: auth.displayName } }) }) }) }),
  },
}));
const emitAuth = (event: string, user: { id: string } | null) =>
  auth.listeners.forEach((cb) => cb(event, user ? { user } : null));

import { PassportQRProvider } from './PassportQRProvider';
import BottomNav from './BottomNav';
import { usePassportQR } from './PassportQRProvider';

// Stands in for any of the surfaces that open the QR (Passport, Route, Trip).
const Opener = () => {
  const { openQR } = usePassportQR();
  return <button onClick={() => openQR('test')}>Perk</button>;
};

const renderNav = () =>
  render(
    <MemoryRouter initialEntries={['/home']}>
      <PassportQRProvider><BottomNav /><Opener /></PassportQRProvider>
    </MemoryRouter>,
  );

beforeEach(() => {
  auth.user = { id: 'u1', email: 'ratt@example.com' };
  auth.displayName = 'Ratt';
  issueToken.mockReset();
  issueToken.mockResolvedValue({ token: 'tok_abc', expiresAt: Date.now() + 60_000 });
});
afterEach(cleanup);

describe('passport QR reach', () => {
  it('has the Passport as a tab, and the QR opens in one tap', async () => {
    renderNav();
    // Three places: make a Routte, explore, and the Passport (which opens on
    // its QR). No fourth QR slot any more.
    expect(screen.getAllByRole('link')).toHaveLength(3);
    expect(screen.getByRole('link', { name: /passport/i })).toHaveAttribute('href', '/passport');
    const button = screen.getByRole('button', { name: /perk/i });
    await userEvent.click(button);
    // The code is minted as soon as it opens — no second tap, no navigation.
    await waitFor(() => expect(issueToken).toHaveBeenCalledTimes(1));
  });

  it('shows staff a Thai instruction whatever language the member runs', async () => {
    // A visitor's app is in English; the person scanning it is Thai. The staff
    // line must not follow the member's language.
    renderNav();
    await userEvent.click(screen.getByRole('button', { name: /perk/i }));
    await waitFor(() =>
      expect(screen.getByText(/สแกนรหัสนี้ในแอป Routte Merchant/)).toBeInTheDocument(),
    );
    expect(screen.getByText(/Scan this in the Routte Merchant app/)).toBeInTheDocument();
  });

  it("never shows the previous member's name after someone else signs in", async () => {
    // The provider sits above the router and outlives sign-out. Its cached
    // name and tier used to stay for the life of the app — the next member on
    // the same phone showed staff the last one's name.
    renderNav();
    emitAuth('INITIAL_SESSION', { id: 'u1' });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /perk/i }));
    expect(await screen.findByText('Ratt')).toBeInTheDocument();

    // Signing out also closes the sheet; it animates away.
    await act(async () => { emitAuth('SIGNED_OUT', null); });
    await waitFor(() => expect(screen.queryByText('Ratt')).not.toBeInTheDocument());

    auth.user = { id: 'u2', email: 'noi@example.com' };
    auth.displayName = 'Noi';
    await act(async () => { emitAuth('SIGNED_IN', { id: 'u2' }); });
    await user.click(screen.getByRole('button', { name: /perk/i }));
    expect(await screen.findByText('Noi')).toBeInTheDocument();
    expect(screen.queryByText('Ratt')).not.toBeInTheDocument();
  });
});
