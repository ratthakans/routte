import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, v?: Record<string, unknown>) => (v ? `${k} ${Object.values(v).join('/')}` : k), i18n: { language: 'en' } }),
  Trans: () => null,
}));
vi.mock('./useLang', () => ({ useLang: () => 'en' }));
const api = vi.hoisted(() => ({ redeemStop: vi.fn(), fetchWallet: vi.fn(), trackPass: vi.fn() }));
vi.mock('@/lib/pass', () => ({ ...api, thb: (n: number) => `฿${n / 100}` }));

import RedeemScreen from './RedeemScreen';
import { clockText, sinceText } from './RedeemProof';

const stop = { id: 's2', position: 2, timeSlot: '10:30', title: 'Print', menu: 'Postcard + tea', menuTh: 'โปสการ์ด + ชา', why: '', venue: 'Print Studio', lat: null, lng: null, photoUrl: null, storeValueSatang: 35000, redeemedAt: null };
const open = () => render(<RedeemScreen token="t" stop={stop} total={4} onClose={() => {}} onDone={() => {}} />);
const slide = async () => { await act(async () => { fireEvent.keyDown(screen.getByRole('button', { name: 'pass.redeem.slide' }), { key: 'Enter' }); }); };

describe('redeeming a stop', () => {
  beforeEach(() => { Object.values(api).forEach((f) => f.mockReset()); });
  afterEach(cleanup);

  it('asks, then slides, then shows the proof screen', async () => {
    api.redeemStop.mockResolvedValue({ ok: true, data: { redeemedAt: Date.now() } });
    open();
    expect(screen.queryByRole('button', { name: 'pass.redeem.slide' })).toBeNull();
    fireEvent.click(screen.getByText('pass.redeem.readyYes'));
    expect(api.redeemStop).not.toHaveBeenCalled();
    expect(screen.queryByTestId('redeem-proof')).toBeNull();
    await slide();
    const proof = screen.getByTestId('redeem-proof');
    expect(proof.textContent).toContain('Print Studio');
    expect(proof.textContent).toContain('pass.redeem.stopOf 2/4');
    expect(proof.textContent).toContain('Postcard + tea');
    expect(proof.textContent).toContain('โปสการ์ด + ชา');
    expect(api.trackPass.mock.calls.map((c) => c[0])).toEqual(['pass_redeem_started', 'pass_redeemed']);
  });

  it('shows no proof when the slide fails, and lets the guest try again', async () => {
    api.redeemStop.mockResolvedValue({ ok: false, code: 'network' });
    open();
    fireEvent.click(screen.getByText('pass.redeem.readyYes'));
    await slide();
    expect(screen.queryByTestId('redeem-proof')).toBeNull();
    expect(screen.getByRole('alert').textContent).toBe('pass.redeem.failedConfirm');
    expect(screen.getByRole('button', { name: 'pass.redeem.slide' })).toBeTruthy();
  });

  it('recovers the proof, with the real time, when the first answer was lost', async () => {
    const at = Date.parse('2026-12-03T03:00:00Z');
    api.redeemStop.mockResolvedValueOnce({ ok: false, code: 'network' }).mockResolvedValueOnce({ ok: false, code: 'already_redeemed' });
    api.fetchWallet.mockResolvedValue({ ok: true, data: { route: { stops: [{ id: 's2', redeemedAt: new Date(at).toISOString() }] } } });
    open();
    fireEvent.click(screen.getByText('pass.redeem.readyYes'));
    await slide();
    await slide();
    expect(screen.getByTestId('redeem-proof').textContent).toContain(`pass.redeem.redeemedAt ${clockText(at)}`);
  });

  it('refuses a stop someone else already spent: no proof', async () => {
    api.redeemStop.mockResolvedValue({ ok: false, code: 'already_redeemed' });
    open();
    fireEvent.click(screen.getByText('pass.redeem.readyYes'));
    await slide();
    expect(screen.queryByTestId('redeem-proof')).toBeNull();
    expect(screen.getByRole('alert').textContent).toContain('pass.err.already_redeemed');
  });

  it('formats Bangkok time and elapsed time', () => {
    expect(clockText(Date.parse('2026-12-03T03:04:05Z'))).toBe('10:04:05');
    expect(sinceText(7)).toBe('0:07');
    expect(sinceText(3725)).toBe('1:02:05');
    expect(sinceText(-3)).toBe('0:00');
  });
});
