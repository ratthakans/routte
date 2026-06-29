// Best-effort Web Vitals ingestion. Stores into web_vitals table.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body.name !== 'string' || typeof body.value !== 'number') {
      return new Response(JSON.stringify({ error: 'bad payload' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const SB_URL = Deno.env.get('SUPABASE_URL')!;
    const SB_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const sb = createClient(SB_URL, SB_KEY);
    await sb.from('web_vitals').insert({
      metric_name: body.name,
      metric_value: body.value,
      rating: body.rating ?? null,
      metric_id: body.id ?? null,
      session_id: body.session ?? null,
      path: body.path ?? null,
      ua: body.ua ?? null,
    });
    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : 'err' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
