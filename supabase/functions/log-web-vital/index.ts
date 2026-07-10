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
    // Unauthenticated service-role insert — cap per IP so it can't be used to
    // spam-pollute the web_vitals table. A page load emits only a handful.
    const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
    const { data: rl } = await sb.rpc('consume_rate_limit', { _key: `webvital:${ip}`, _max: 200, _window_seconds: 3600 });
    const row: any = Array.isArray(rl) ? rl[0] : rl;
    if (row?.allowed === false) {
      return new Response(JSON.stringify({ ok: false, throttled: true }), {
        status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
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
