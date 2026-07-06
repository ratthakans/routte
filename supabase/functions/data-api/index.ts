// Routte Market API — keyed, self-serve access to the anonymized aggregate.
// The API key is the access boundary; the function runs the compute with the
// service role. Usage:
//   curl -H "x-api-key: rtk_live_..." \
//        "https://<project>.functions.supabase.co/data-api?days=30&k=1"
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-api-key',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  const key = req.headers.get('x-api-key') || '';
  if (!key.startsWith('rtk_')) {
    return json({ error: 'missing_api_key', hint: 'Send your key in the x-api-key header.' }, 401);
  }

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  const hash = await sha256Hex(key);
  const { data: keyRow } = await admin
    .from('data_api_keys')
    .select('id, plan, active, call_count')
    .eq('key_hash', hash)
    .maybeSingle();

  if (!keyRow || !keyRow.active) return json({ error: 'invalid_or_revoked_key' }, 401);

  const url = new URL(req.url);
  const days = Math.min(Math.max(parseInt(url.searchParams.get('days') || '30', 10) || 30, 1), 365);
  // k-anonymity floor: never below 1; production sales should pass a higher floor.
  const k = Math.max(parseInt(url.searchParams.get('k') || '1', 10) || 1, 1);

  const { data: report, error } = await admin.rpc('_market_intelligence_compute', { p_days: days, p_k: k });
  if (error) return json({ error: 'compute_failed', detail: error.message }, 500);

  // best-effort usage accounting
  await admin
    .from('data_api_keys')
    .update({ last_used_at: new Date().toISOString(), call_count: (keyRow.call_count ?? 0) + 1 })
    .eq('id', keyRow.id);

  return json({ ok: true, plan: keyRow.plan, query: { days, k }, report });
});
