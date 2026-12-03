import { beforeEach, describe, expect, it, vi } from 'vitest';
import { captureRef, REF_WINDOW_DAYS } from './pass';

// A tiny browser: a URL with a query string and a localStorage.
const setup = (search: string) => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
  vi.stubGlobal('window', { location: { search } });
  return store;
};

describe('partner ref: first touch within 30 days', () => {
  const DAY = 864e5;
  beforeEach(() => vi.unstubAllGlobals());

  it('keeps the first code; a later link inside the window does not replace it', () => {
    const store = setup('?ref=hotel-a');
    expect(captureRef(0)).toBe('hotel-a');
    vi.stubGlobal('window', { location: { search: '?ref=creator-b' } });
    expect(captureRef(10 * DAY)).toBe('hotel-a');
    expect(JSON.parse(store.get('routte_pass_ref')!).code).toBe('hotel-a');
  });
  it('a new code counts once the window has lapsed', () => {
    setup('?ref=hotel-a');
    captureRef(0);
    vi.stubGlobal('window', { location: { search: '?ref=creator-b' } });
    expect(captureRef((REF_WINDOW_DAYS + 1) * DAY)).toBe('creator-b');
  });
  it('without a link, the stored code is returned until it lapses, then nothing', () => {
    setup('?ref=hotel-a');
    captureRef(0);
    vi.stubGlobal('window', { location: { search: '' } });
    expect(captureRef(29 * DAY)).toBe('hotel-a');
    expect(captureRef(31 * DAY)).toBeNull();
  });
  it('keeps a bare code stored by the old live site and starts its window then', () => {
    const store = setup('?ref=creator-b');
    store.set('routte_pass_ref', 'hotel-a');
    expect(captureRef(5 * DAY)).toBe('hotel-a');
    expect(JSON.parse(store.get('routte_pass_ref')!)).toEqual({ code: 'hotel-a', ts: 5 * DAY });
  });
  it('ignores codes that are not simple slugs', () => {
    setup('?ref=<script>');
    expect(captureRef(0)).toBeNull();
  });
});
