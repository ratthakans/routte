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

const renderNav = () =>
  render(
    <MemoryRouter initialEntries={['/home']}>
      <PassportQRProvider><BottomNav /></PassportQRProvider>
    </MemoryRouter>,
  );

beforeEach(() => {
  issueToken.mockReset();
  issueToken.mockResolvedValue({ token: 'tok_abc', expiresAt: Date.now() + 60_000 });
});
afterEach(cleanup);

describe('passport QR reach', () => {
  it('is one tap from the bottom nav', async () => {
    renderNav();
    const button = screen.getByRole('button', { name: /perk|ใช้สิทธิ์/i });
    await userEvent.click(button);
    // The code is minted as soon as it opens — no second tap, no navigation.
    await waitFor(() => expect(issueToken).toHaveBeenCalledTimes(1));
  });

  it('shows staff a Thai instruction whatever language the member runs', async () => {
    // A visitor's app is in English; the person scanning it is Thai. The staff
    // line must not follow the member's language.
    renderNav();
    await userEvent.click(screen.getByRole('button', { name: /perk|ใช้สิทธิ์/i }));
    await waitFor(() =>
      expect(screen.getByText(/สแกนรหัสนี้ในแอป ROUTTE Merchant/)).toBeInTheDocument(),
    );
    expect(screen.getByText(/Scan this in the ROUTTE Merchant app/)).toBeInTheDocument();
  });
});
