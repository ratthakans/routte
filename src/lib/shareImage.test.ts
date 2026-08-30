// The share card said "Saved to device" while saving nothing. These pin the
// four endings apart, because telling them apart is the entire fix.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const isNative = vi.fn();
const share = vi.fn();
const writeFile = vi.fn();
const getUri = vi.fn();
const open = vi.fn();

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => isNative() } }));
vi.mock('@capacitor/share', () => ({ Share: { share: (...a: unknown[]) => share(...a) } }));
vi.mock('@capacitor/filesystem', () => ({
  Filesystem: { writeFile: (...a: unknown[]) => writeFile(...a), getUri: (...a: unknown[]) => getUri(...a) },
  Directory: { Cache: 'CACHE' },
}));

import { shareImage } from './shareImage';

const blob = () => new Blob(['x'], { type: 'image/png' });
const call = () => shareImage({ blob: blob(), filename: 'card.png', title: 'T', text: 'X' });

beforeEach(() => {
  vi.clearAllMocks();
  getUri.mockResolvedValue({ uri: 'file:///cache/card.png' });
  writeFile.mockResolvedValue({});
  share.mockResolvedValue({});
});

describe('on device', () => {
  beforeEach(() => isNative.mockReturnValue(true));

  it('writes the card to disk and hands the OS a file, not a Blob', async () => {
    // @capacitor/share only takes file URIs — passing a Blob is what silently
    // did nothing before.
    expect(await call()).toBe('shared');
    expect(writeFile).toHaveBeenCalledOnce();
    expect(share).toHaveBeenCalledWith(expect.objectContaining({ files: ['file:///cache/card.png'] }));
  });

  it('strips the data: prefix off the base64 it writes', async () => {
    await call();
    const data = writeFile.mock.calls[0][0].data as string;
    expect(data.startsWith('data:')).toBe(false);
    expect(data.length).toBeGreaterThan(0);
  });

  it('reads a dismissed sheet as cancelled, not as failure', async () => {
    // The plugin throws when someone backs out; a red toast for that is wrong.
    share.mockRejectedValue(new Error('Share canceled'));
    expect(await call()).toBe('cancelled');
  });

  it('reports a real failure as failure', async () => {
    writeFile.mockRejectedValue(new Error('disk full'));
    expect(await call()).toBe('failed');
  });
});

describe('on the web', () => {
  beforeEach(() => isNative.mockReturnValue(false));

  it('uses the share sheet when the browser has one', async () => {
    const webShare = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, canShare: () => true, share: webShare });
    expect(await call()).toBe('shared');
    expect(webShare).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
  });

  it('falls back to a download, and says so — the two are not the same event', async () => {
    // 'downloaded' is silent and needs a toast; 'shared' is its own feedback.
    vi.stubGlobal('navigator', { ...navigator, canShare: undefined, share: undefined });
    vi.stubGlobal('URL', { ...URL, createObjectURL: () => 'blob:x', revokeObjectURL: () => {} });
    expect(await call()).toBe('downloaded');
    vi.unstubAllGlobals();
  });
});
