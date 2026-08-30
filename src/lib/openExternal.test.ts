// Every external link in the app was dead on device, and checkout took the
// app's own webview out to Stripe with no way back. Both fixes turn on one
// thing: what happens on native must not be what happens in a browser.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const isNative = vi.fn();
const browserOpen = vi.fn();
const addListener = vi.fn();
const removeSub = vi.fn();

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => isNative() } }));
vi.mock('@capacitor/browser', () => ({
  Browser: {
    open: (...a: unknown[]) => browserOpen(...a),
    addListener: (...a: unknown[]) => addListener(...a),
  },
}));

import { openExternal, openCheckout } from './openExternal';

beforeEach(() => {
  vi.clearAllMocks();
  browserOpen.mockResolvedValue(undefined);
  addListener.mockResolvedValue({ remove: removeSub });
});

describe('openExternal', () => {
  it('goes through the in-app browser on device', async () => {
    // window.open from https://localhost creates a window that is never
    // presented — no error, nothing. That was the Maps button.
    isNative.mockReturnValue(true);
    const winOpen = vi.fn();
    vi.stubGlobal('open', winOpen);

    await openExternal('https://maps.google.com/x');

    expect(browserOpen).toHaveBeenCalledWith({ url: 'https://maps.google.com/x' });
    expect(winOpen).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('still uses window.open on the web', async () => {
    isNative.mockReturnValue(false);
    const winOpen = vi.fn();
    vi.stubGlobal('open', winOpen);

    await openExternal('https://example.com', 'noopener,sponsored');

    expect(winOpen).toHaveBeenCalledWith('https://example.com', '_blank', 'noopener,sponsored');
    expect(browserOpen).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe('openCheckout', () => {
  it('never navigates the app itself out to Stripe', async () => {
    isNative.mockReturnValue(true);
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, set href(v: string) { assign(v); } });

    await openCheckout('https://checkout.stripe.com/pay/x');

    expect(browserOpen).toHaveBeenCalledWith(
      expect.objectContaining({ url: 'https://checkout.stripe.com/pay/x' }),
    );
    expect(assign).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('calls back once the sheet closes, after the webhook has had a beat', async () => {
    vi.useFakeTimers();
    isNative.mockReturnValue(true);
    const onReturn = vi.fn();

    await openCheckout('https://checkout.stripe.com/pay/x', onReturn);

    const [event, handler] = addListener.mock.calls[0] as [string, () => void];
    expect(event).toBe('browserFinished');

    handler();
    // Stripe redirects the moment it takes the card; the webhook that grants
    // the thing lands after. Refetching immediately reads the old row.
    expect(onReturn).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1500);
    expect(onReturn).toHaveBeenCalledOnce();

    vi.useRealTimers();
  });
});
