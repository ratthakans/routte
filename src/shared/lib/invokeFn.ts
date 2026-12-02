// Resilient invoke wrapper: timeout + 1 retry.
// Use with edge functions to surface clear errors and avoid hung "loading" UI.
//
// Backend-agnostic: nothing here imports a client. Call createInvokeFn() with
// the transport (the member app binds Supabase in src/lib/invokeFn.ts).

export interface InvokeOpts {
  body?: unknown;
  timeoutMs?: number;
  retries?: number; // additional attempts after the first one
}

export class InvokeError extends Error {
  code?: string;
  constructor(message: string, public cause?: unknown) {
    super(message);
    this.name = 'InvokeError';
    // Carry the server's structured code (free_limit / no_pois / …) through the
    // wrapper so callers can branch on it — without this the code was lost and
    // e.g. the free-limit upgrade screen never showed.
    if (cause && typeof cause === 'object' && 'code' in cause) {
      this.code = (cause as { code?: string }).code;
    }
  }
}

/** The minimal backend surface this module needs. */
export interface InvokeDeps {
  /** Calls a function and resolves `{ data, error }` (the supabase-js shape). */
  invoke: (name: string, opts: { body?: unknown }) => Promise<{ data: unknown; error: unknown }>;
  /** The signed-in access token, if any (streaming sends it; falls back to `anonKey`). */
  getAccessToken: () => Promise<string | null | undefined>;
  /** Base URL of the functions endpoint, e.g. `https://x.supabase.co/functions/v1`. */
  functionsUrl: string;
  /** Public key sent as `apikey` and as the bearer when nobody is signed in. */
  anonKey: string;
}

export interface StreamOpts {
  body?: unknown;
  timeoutMs?: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onChunk: (chunk: any) => void;
  onOpen?: () => void;
}

export function createInvokeFn(deps: InvokeDeps) {
  return { invokeFn: <T = unknown>(name: string, opts: InvokeOpts = {}) => invoke<T>(deps, name, opts), streamFn: (name: string, opts: StreamOpts) => stream(deps, name, opts) };
}

async function invoke<T = unknown>(deps: InvokeDeps, name: string, opts: InvokeOpts = {}): Promise<T> {
  const { body, timeoutMs = 30_000, retries = 1 } = opts;
  let lastErr: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    // supabase-js doesn't forward an AbortSignal, so enforce the timeout by
    // racing the invoke against a rejecting timer — a hung function now fails
    // loudly instead of spinning forever.
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`Timed out after ${timeoutMs}ms`)), timeoutMs);
    });
    try {
      const { data, error } = await Promise.race([
        deps.invoke(name, { body }),
        timeout,
      ]);
      clearTimeout(timer);
      if (error) throw error;
      if (data && typeof data === 'object' && 'error' in (data as any) && (data as any).error) {
        // Preserve the server's structured code (e.g. 'free_limit', 'no_pois')
        // on the thrown error so callers can branch on it instead of only
        // seeing a generic message.
        const err = new Error((data as any).error) as Error & { code?: string };
        err.code = (data as any).code;
        throw err;
      }
      return data as T;
    } catch (e) {
      clearTimeout(timer);
      lastErr = e;
      // A structured server state (free_limit / no_pois / …) won't change on
      // retry — stop immediately instead of burning another request.
      const structured = e && typeof e === 'object' && 'code' in e && (e as { code?: string }).code;
      if (structured) break;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
      }
    }
  }

  const message = lastErr instanceof Error ? lastErr.message : 'Request failed';
  throw new InvokeError(message, lastErr);
}

/**
 * NDJSON streaming invoke — one parsed object per line, delivered as it lands.
 *
 * the functions client's invoke() buffers the whole body before it resolves, which
 * defeats the point, so this goes to the function URL directly with the same
 * auth headers the client would have sent. Returns the number of chunks
 * delivered; zero means the stream opened and closed empty, which callers
 * should treat as a failure and fall back to invokeFn().
 */
async function stream(deps: InvokeDeps, name: string, opts: StreamOpts): Promise<number> {
  const { body, timeoutMs = 75_000, onChunk, onOpen } = opts;
  const url = `${deps.functionsUrl}/${name}`;
  const anon = deps.anonKey;
  const accessToken = await deps.getAccessToken();

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: anon,
        Authorization: `Bearer ${accessToken || anon}`,
      },
      body: JSON.stringify(body ?? {}),
      signal: ctrl.signal,
    });
    if (!res.ok || !res.body) {
      // A structured server state (free_limit / no_pois) still arrives as JSON
      // even on the streaming path — surface its code so the caller can branch.
      let payload: any = null;
      try { payload = await res.json(); } catch { /* not JSON */ }
      const err = new Error(payload?.error || `HTTP ${res.status}`) as Error & { code?: string };
      err.code = payload?.code;
      throw err;
    }
    // The server has accepted the request and is working on it — from here a
    // retry is a second run, not a reconnection.
    onOpen?.();

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    let count = 0;
    const flushLine = (line: string) => {
      const t = line.trim();
      if (!t) return;
      // One malformed line must not kill a stream whose earlier lines were good.
      try { onChunk(JSON.parse(t)); count++; } catch { /* partial or junk */ }
    };
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf('\n')) !== -1) {
        flushLine(buf.slice(0, nl));
        buf = buf.slice(nl + 1);
      }
    }
    flushLine(buf);
    return count;
  } finally {
    clearTimeout(timer);
  }
}
