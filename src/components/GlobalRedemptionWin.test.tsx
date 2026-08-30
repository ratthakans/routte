// The celebration is the moment the product works, and until build 32 it only
// ran on the Passport screen. These hold the two things that make it reliable:
// it fires wherever the member is, and it fires exactly once.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, cleanup } from '@testing-library/react';
import '@/i18n';

const closeQR = vi.fn();
const handlers: Record<string, (p: { new: Record<string, unknown> }) => void> = {};
const sweepResult: { data: Record<string, unknown> | null } = { data: null };

vi.mock('@/components/PassportQRProvider', () => ({
  usePassportQR: () => ({ openQR: vi.fn(), closeQR }),
}));
vi.mock('canvas-confetti', () => ({ default: vi.fn() }));
vi.mock('@/lib/haptic', () => ({ haptic: vi.fn() }));
vi.mock('@/lib/analytics', () => ({ track: vi.fn(), reportError: vi.fn() }));
vi.mock('@/lib/share', () => ({ shareContent: vi.fn() }));
vi.mock('@/lib/passport', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  getStamps: vi.fn(async () => ({ stamps: [], savedTotal: 480, count: 3 })),
}));
vi.mock('@/integrations/supabase/client', () => {
  const chain = {
    select: () => chain, eq: () => chain, gt: () => chain, order: () => chain, limit: () => chain,
    maybeSingle: async () => sweepResult,
  };
  return {
    supabase: {
      auth: { getUser: vi.fn(async () => ({ data: { user: { id: 'u1' } } })) },
      from: () => chain,
      channel: () => {
        const ch: Record<string, unknown> = {};
        ch.on = (_t: string, cfg: { event: string }, cb: (p: { new: Record<string, unknown> }) => void) => {
          handlers[cfg.event] = cb; return ch;
        };
        ch.subscribe = () => ch;
        return ch;
      },
      removeChannel: vi.fn(),
    },
  };
});

import GlobalRedemptionWin from './GlobalRedemptionWin';

const confirmed = (id: string) => ({ id, status: 'confirmed', value_desc: '20% off', amount: 120, poi_name: 'Aroma Café' });

beforeEach(() => { vi.clearAllMocks(); sweepResult.data = null; for (const k of Object.keys(handlers)) delete handlers[k]; });
afterEach(cleanup);

describe('redemption celebration', () => {
  it('fires from a realtime confirmation, wherever the member is', async () => {
    render(<GlobalRedemptionWin />);
    await waitFor(() => expect(handlers.UPDATE).toBeTypeOf('function'));

    handlers.UPDATE({ new: confirmed('r1') });

    // The QR is dismissed on the member's behalf — it was the only thing still
    // on screen, and leaving it up reads as "nothing happened".
    await waitFor(() => expect(closeQR).toHaveBeenCalled());
    expect(await screen.findByText(/Perk redeemed/i)).toBeInTheDocument();
  });

  it('celebrates once when INSERT and UPDATE both land', async () => {
    render(<GlobalRedemptionWin />);
    await waitFor(() => expect(handlers.INSERT).toBeTypeOf('function'));

    handlers.INSERT({ new: confirmed('r1') });
    handlers.UPDATE({ new: confirmed('r1') });
    await waitFor(() => expect(closeQR).toHaveBeenCalledTimes(1));
  });

  it('ignores a row that is not confirmed yet', async () => {
    render(<GlobalRedemptionWin />);
    await waitFor(() => expect(handlers.UPDATE).toBeTypeOf('function'));

    handlers.UPDATE({ new: { ...confirmed('r2'), status: 'verified' } });
    await new Promise((r) => setTimeout(r, 50));
    expect(closeQR).not.toHaveBeenCalled();
  });

  it('sweeps up a confirmation that landed while the socket was down', async () => {
    // The counter case: the phone is asleep while staff scan and enter the
    // bill, so realtime is not connected when the row flips.
    sweepResult.data = confirmed('r3');
    render(<GlobalRedemptionWin />);
    await waitFor(() => expect(closeQR).toHaveBeenCalled());
    expect(await screen.findByText(/Perk redeemed/i)).toBeInTheDocument();
  });
});
