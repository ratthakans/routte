// The QR is the app's one irreplaceable feature and it used to be three taps
// deep, unreachable entirely from the trip screens. These lock in the reach.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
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
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getUser: vi.fn(async () => ({ data: { user: { id: 'u1', email: 'ratt@example.com' } } })) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { display_name: 'Ratt' } }) }) }) }),
  },
}));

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
});
