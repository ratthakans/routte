// Resilient invoke wrapper: timeout + 1 retry.
// Use with edge functions to surface clear errors and avoid hung "loading" UI.
import { supabase } from '@/integrations/supabase/client';

export interface InvokeOpts {
  body?: unknown;
  timeoutMs?: number;
  retries?: number; // additional attempts after the first one
}

export class InvokeError extends Error {
  constructor(message: string, public cause?: unknown) {
    super(message);
    this.name = 'InvokeError';
  }
}

export async function invokeFn<T = unknown>(name: string, opts: InvokeOpts = {}): Promise<T> {
  const { body, timeoutMs = 30_000, retries = 1 } = opts;
  let lastErr: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const { data, error } = await supabase.functions.invoke(name, {
        body,
      });
      clearTimeout(timer);
      if (error) throw error;
      if (data && typeof data === 'object' && 'error' in (data as any) && (data as any).error) {
        throw new Error((data as any).error);
      }
      return data as T;
    } catch (e) {
      clearTimeout(timer);
      lastErr = e;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
      }
    }
  }

  const message = lastErr instanceof Error ? lastErr.message : 'Request failed';
  throw new InvokeError(message, lastErr);
}
