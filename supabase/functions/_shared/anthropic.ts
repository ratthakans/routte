// Claude (Anthropic) JSON helper — replaces the Lovable AI gateway.
//
// The old code POSTed an OpenAI-style chat/completions request to
// ai.gateway.lovable.dev and read choices[0].message.content. This helper takes
// a system + user prompt and returns parsed JSON from Claude's Messages API.
//
// Notes for Claude Opus 4.8:
//  - No assistant "prefill" (a trailing assistant turn) — it returns HTTP 400.
//    We force JSON via the system instruction + robust extraction instead.
//  - No temperature / top_p (removed on 4.8). Thinking is off by default, which
//    keeps these interactive endpoints fast.
const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';

// Haiku by default. Opus was the fallback here while nothing was pinned, which
// meant every call that forgot to name a model quietly billed at roughly five
// times the rate — and the two that did forget (concierge, suggest-vibes) are
// the ones a member can trigger repeatedly. Route generation names Haiku
// explicitly and is unaffected either way. The env var still wins, so a single
// deployment setting can move everything back without a code change.
function model(): string {
  return Deno.env.get('ANTHROPIC_MODEL') || 'claude-haiku-4-5-20251001';
}

/** Pull a JSON object/array out of a model response, tolerating ```json fences. */
export function extractJson(text: string): any {
  let t = (text || '').trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1].trim();
  const firstObj = t.indexOf('{');
  const firstArr = t.indexOf('[');
  let start = firstObj;
  if (firstArr !== -1 && (firstObj === -1 || firstArr < firstObj)) start = firstArr;
  if (start > 0) {
    const lastObj = t.lastIndexOf('}');
    const lastArr = t.lastIndexOf(']');
    const end = Math.max(lastObj, lastArr);
    if (end > start) t = t.slice(start, end + 1);
  }
  return JSON.parse(t);
}

/**
 * Ask Claude for a strict-JSON response and return it parsed.
 * `system` should describe the schema; the prompts already end with "Output
 * strict JSON only", which Opus 4.8 follows reliably.
 */
export async function aiJson(opts: {
  system: string;
  user: string;
  maxTokens?: number;
  /** Override the model for this call (else ANTHROPIC_MODEL / default). */
  model?: string;
  /** output_config.effort for models that take it (Sonnet 5.5 defaults to high). */
  effort?: 'low' | 'medium' | 'high';
  /**
   * Sonnet 5.5 only: no thinking pass (`between_tools`) and a server-side
   * fallback if the request is declined, so a refusal still returns prose
   * instead of an empty body that fails JSON parsing.
   */
  sonnet55?: boolean;
  /** Skip the thinking pass (Haiku 5.5 thinks by default; fine at effort ≤ high). */
  noThinking?: boolean;
}): Promise<any> {
  const key = Deno.env.get('ANTHROPIC_API_KEY');
  if (!key) throw new Error('ANTHROPIC_API_KEY missing');

  // One retry, but only for transient failures (timeout / overload / parse
  // slip). Hard 4xx errors (bad key, bad request) fail immediately.
  let lastErr: unknown;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(ANTHROPIC_URL, {
        method: 'POST',
        headers: {
          'x-api-key': key,
          'anthropic-version': '2023-06-01',
          'content-type': 'application/json',
          ...(opts.sonnet55 ? { 'anthropic-beta': 'server-side-fallback-2026-07-01' } : {}),
        },
        body: JSON.stringify({
          model: opts.model || model(),
          max_tokens: opts.maxTokens ?? 8000,
          system: `${opts.system}\n\nReturn ONLY raw JSON — no markdown, no code fences, no commentary.`,
          messages: [{ role: 'user', content: opts.user }],
          ...(opts.effort ? { output_config: { effort: opts.effort } } : {}),
          ...(opts.sonnet55 ? { thinking: { type: 'between_tools' }, fallbacks: 'default' } : {}),
          ...(opts.noThinking ? { thinking: { type: 'disabled' } } : {}),
        }),
        signal: AbortSignal.timeout(60_000),
      });

      if (!res.ok) {
        const txt = await res.text();
        const retryable = res.status === 429 || res.status >= 500;
        if (!retryable) throw new Error(`Anthropic ${res.status}: ${txt}`);
        throw new RetryableError(`Anthropic ${res.status}: ${txt.slice(0, 200)}`);
      }

      const data = await res.json();
      const text = Array.isArray(data?.content)
        ? data.content.filter((b: any) => b?.type === 'text').map((b: any) => b.text || '').join('')
        : '';
      try {
        return extractJson(text);
      } catch {
        throw new RetryableError('AI returned malformed JSON');
      }
    } catch (e) {
      lastErr = e;
      const transient = e instanceof RetryableError ||
        (e instanceof DOMException && e.name === 'TimeoutError');
      if (!transient || attempt === 2) throw e;
      console.warn(`[aiJson] attempt ${attempt} failed (${(e as Error).message}) — retrying`);
    }
  }
  throw lastErr;
}

class RetryableError extends Error {}

/** Multi-turn chat → plain text reply (for the concierge). */
export async function aiChat(opts: {
  system: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  maxTokens?: number;
}): Promise<string> {
  const key = Deno.env.get('ANTHROPIC_API_KEY');
  if (!key) throw new Error('ANTHROPIC_API_KEY missing');

  const res = await fetch(ANTHROPIC_URL, {
    method: 'POST',
    headers: {
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: model(),
      max_tokens: opts.maxTokens ?? 1024,
      system: opts.system,
      messages: opts.messages,
    }),
    signal: AbortSignal.timeout(45_000),
  });

  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Anthropic ${res.status}: ${txt}`);
  }
  const data = await res.json();
  return Array.isArray(data?.content)
    ? data.content.map((b: any) => b?.text || '').join('').trim()
    : '';
}
