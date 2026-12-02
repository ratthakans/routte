// A fast double tap on "Request charge" must send exactly one request-charge,
// and a reply for a charge that is no longer the one on screen must be ignored.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import '@/i18n';

const TOKEN = '123e4567-e89b-42d3-a456-426614174000';
const scanner = { onResult: null as null | ((raw: string) => void) };
const requestCharge = vi.fn();
const cancelCharge = vi.fn(async () => ({ ok: true }));
const awaitChargeResult = vi.fn(() => new Promise(() => {})); // approval never arrives

vi.mock('@/hooks/useQrScanner', () => ({
  useQrScanner: (onResult: (raw: string) => void) => {
    scanner.onResult = onResult;
    return { videoRef: { current: null }, canvasRef: { current: null }, start: vi.fn(), stop: vi.fn(), state: 'running', error: null };
  },
}));
vi.mock('@/lib/merchant', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  requestCharge: (...a: unknown[]) => requestCharge(...a),
  cancelCharge: (...a: unknown[]) => cancelCharge(...(a as [])),
  awaitChargeResult: (...a: unknown[]) => awaitChargeResult(...(a as [])),
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import MerchantScan from './MerchantScan';

const venue = { id: 'v1', name: 'Café', city: 'Phuket' };

async function reachAmountScreen() {
  render(<MerchantScan venue={venue} onClose={vi.fn()} onRecorded={vi.fn()} commissionPct={10} />);
  await act(async () => { await scanner.onResult!(`routte:redeem:${TOKEN}`); });
  fireEvent.change(screen.getByPlaceholderText('0'), { target: { value: '200' } });
  return screen.getByRole('button', { name: /200/ });
}

describe('MerchantScan charge request', () => {
  beforeEach(() => { vi.clearAllMocks(); });
  afterEach(cleanup);

  it('sends one request-charge for a double tap', async () => {
    let resolveReq!: (v: unknown) => void;
    requestCharge.mockReturnValue(new Promise((r) => { resolveReq = r; }));
    const button = await reachAmountScreen();
    // Two taps in the same tick, before React can re-render the button.
    act(() => { fireEvent.click(button); fireEvent.click(button); });
    expect(requestCharge).toHaveBeenCalledTimes(1);
    await act(async () => { resolveReq({ ok: true, charge_id: 'c1', amount: 200 }); });
    expect(requestCharge).toHaveBeenCalledTimes(1);
  });

  it('releases a charge whose reply arrives after staff closed the scanner', async () => {
    let resolveReq!: (v: unknown) => void;
    requestCharge.mockReturnValue(new Promise((r) => { resolveReq = r; }));
    const button = await reachAmountScreen();
    fireEvent.click(button);
    fireEvent.click(screen.getAllByRole('button', { name: /close/i })[0]);
    await act(async () => { resolveReq({ ok: true, charge_id: 'c-late', amount: 200 }); });
    expect(awaitChargeResult).not.toHaveBeenCalled(); // never moved to the awaiting screen
    expect(cancelCharge).toHaveBeenCalledWith('c-late');
  });
});
