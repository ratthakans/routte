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

function model(): string {
  return Deno.env.get('ANTHROPIC_MODEL') || 'claude-opus-4-8';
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
}): Promise<any> {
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
      max_tokens: opts.maxTokens ?? 8000,
      system: `${opts.system}\n\nReturn ONLY raw JSON — no markdown, no code fences, no commentary.`,
      messages: [{ role: 'user', content: opts.user }],
    }),
  });

  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Anthropic ${res.status}: ${txt}`);
  }

  const data = await res.json();
  const text = Array.isArray(data?.content)
    ? data.content.map((b: any) => b?.text || '').join('')
    : '';
  return extractJson(text);
}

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
