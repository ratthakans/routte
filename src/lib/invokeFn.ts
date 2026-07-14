// Resilient invoke wrapper: timeout + 1 retry.
// Use with edge functions to surface clear errors and avoid hung "loading" UI.
import { supabase } from '@/integrations/supabase/client';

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

export async function invokeFn<T = unknown>(name: string, opts: InvokeOpts = {}): Promise<T> {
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
        supabase.functions.invoke(name, { body }),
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
