import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { streamFn } from './invokeFn';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: null } }) } },
}));

/**
 * Build a Response whose body delivers exactly these byte-slices, so a test can
 * put a JSON object's opening brace in one network packet and its closing brace
 * in another — which is the normal case for a route payload of a few KB, and
 * the one a naive "parse each chunk" reader gets wrong.
 */
const bodyOf = (slices: string[]) => {
  const enc = new TextEncoder();
  return new ReadableStream({
    start(c) {
      slices.forEach((s) => c.enqueue(enc.encode(s)));
      c.close();
    },
  });
};

const respond = (slices: string[], init: ResponseInit = {}) =>
  vi.fn().mockResolvedValue(new Response(bodyOf(slices), { status: 200, ...init }));

describe('streamFn', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', respond([]));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('delivers one object per line', async () => {
    vi.stubGlobal('fetch', respond(['{"type":"route","n":1}\n{"type":"prose","n":2}\n']));
    const got: any[] = [];
    const count = await streamFn('generate-route', { onChunk: (c) => got.push(c) });
    expect(count).toBe(2);
    expect(got.map((c) => c.type)).toEqual(['route', 'prose']);
  });

  it('reassembles an object split across network chunks', async () => {
    vi.stubGlobal('fetch', respond(['{"type":"ro', 'ute","stops":[1,2', ',3]}\n']));
    const got: any[] = [];
    await streamFn('generate-route', { onChunk: (c) => got.push(c) });
    expect(got).toEqual([{ type: 'route', stops: [1, 2, 3] }]);
  });

  it('delivers a final line that arrives without a trailing newline', async () => {
    vi.stubGlobal('fetch', respond(['{"a":1}\n{"b":2}']));
    const got: any[] = [];
    const count = await streamFn('generate-route', { onChunk: (c) => got.push(c) });
    expect(count).toBe(2);
    expect(got[1]).toEqual({ b: 2 });
  });

  it('keeps going when one line is malformed', async () => {
    // The route line is what the user is waiting on; a mangled prose line must
    // not take it down with it.
    vi.stubGlobal('fetch', respond(['{"type":"route"}\nnot json\n{"type":"prose"}\n']));
    const got: any[] = [];
    const count = await streamFn('generate-route', { onChunk: (c) => got.push(c) });
    expect(count).toBe(2);
    expect(got.map((c) => c.type)).toEqual(['route', 'prose']);
  });

  it('reports zero chunks for an empty stream so the caller can fall back', async () => {
    vi.stubGlobal('fetch', respond(['']));
    expect(await streamFn('generate-route', { onChunk: () => {} })).toBe(0);
  });

  it('carries the server error code through', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'out of routes', code: 'free_limit' }), { status: 200 }),
    ));
    // A JSON error body has no NDJSON lines — it parses as one chunk, so the
    // caller sees zero *route* chunks and falls back. The 200-with-error shape
    // is handled by invokeFn on that fallback path.
    const got: any[] = [];
    await streamFn('generate-route', { onChunk: (c) => got.push(c) });
    expect(got[0]).toEqual({ error: 'out of routes', code: 'free_limit' });
  });

  it('throws with the code when the server rejects the request outright', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'no pois', code: 'no_pois' }), { status: 404 }),
    ));
    await expect(streamFn('generate-route', { onChunk: () => {} }))
      .rejects.toMatchObject({ message: 'no pois', code: 'no_pois' });
  });
});
