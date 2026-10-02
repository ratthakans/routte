// The countdown ticks four times a second. When the window lapsed it called
// mint on every tick with nothing to stop a second call while the first was
// out — and after a failure it never stopped at all, holding the member inside
// the rate limit for as long as the sheet stayed open.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import '@/i18n';

const issueToken = vi.fn();
vi.mock('@/lib/passport', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  issueToken: (...a: unknown[]) => issueToken(...a),
}));
vi.mock('@/lib/haptic', () => ({ haptic: vi.fn() }));

import PassportQR from './PassportQR';

const renderQR = () =>
  render(<PassportQR open onClose={() => {}} tierIcon="★" memberName="Ratt" />);

// Let pending promise callbacks (the mocked RPC) settle inside act.
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const advance = (ms: number) => act(async () => { vi.advanceTimersByTime(ms); await Promise.resolve(); });

beforeEach(() => {
  vi.useFakeTimers();
  issueToken.mockReset();
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('PassportQR refresh', () => {
  it('mints once per expiry, however many ticks pass while it is out', async () => {
    issueToken.mockResolvedValueOnce({ token: 'tok_1', expiresAt: Date.now() + 60_000 });
    let answer!: (v: unknown) => void;
    issueToken.mockImplementationOnce(() => new Promise((r) => { answer = r; }));

    renderQR();
    await flush();
    expect(issueToken).toHaveBeenCalledTimes(1);

    // The window lapses; the refresh goes out and hangs for two seconds —
    // eight ticks — without a second request.
    await advance(60_000);
    await advance(2_000);
    expect(issueToken).toHaveBeenCalledTimes(2);

    await act(async () => { answer({ token: 'tok_2', expiresAt: Date.now() + 60_000 }); });
    await advance(1_000);
    expect(issueToken).toHaveBeenCalledTimes(2);
  });

  it('stops refreshing after a failure and lets the member retry, after a pause', async () => {
    issueToken.mockResolvedValueOnce({ token: 'tok_1', expiresAt: Date.now() + 60_000 });
    issueToken.mockResolvedValueOnce({ error: 'rate_limited' });

    renderQR();
    await flush();
    await advance(60_000);
    await flush();
    expect(issueToken).toHaveBeenCalledTimes(2);

    // Retry is there, held back for a moment after a rate limit…
    expect(screen.getByRole('button', { name: /retry/i })).toBeDisabled();

    // …and nothing goes out on its own — the old loop fired every 250ms here.
    await advance(30_000);
    expect(issueToken).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: /retry/i })).toBeEnabled();

    issueToken.mockResolvedValueOnce({ token: 'tok_3', expiresAt: Date.now() + 60_000 });
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    await flush();
    expect(issueToken).toHaveBeenCalledTimes(3);
  });
});
