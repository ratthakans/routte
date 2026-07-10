// Maintenance jobs: refresh materialized views + cleanup stale cache.
// Invoked internally (a future pg_cron job must pass the shared secret header).
// Guarded so the public endpoint can't be used to spam matview refreshes /
// cache flushes (DB-load abuse). Reuses the internal PUSH_SECRET.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const secret = Deno.env.get('PUSH_SECRET') ?? '';
  if (!secret || req.headers.get('x-maint-secret') !== secret) {
    return new Response('forbidden', { status: 403, headers: corsHeaders });
  }

  const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
  const SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!SUPABASE_URL || !SERVICE_ROLE) {
    return new Response(JSON.stringify({ error: 'service role missing' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE);
  const url = new URL(req.url);
  const job = url.searchParams.get('job') || 'all';
  const t0 = Date.now();
  const ran: Record<string, unknown> = {};

  try {
    if (job === 'all' || job === 'poi_quality') {
      const { error } = await admin.rpc('refresh_poi_quality' as any);
      ran.poi_quality = error ? `error: ${error.message}` : 'ok';
    }
    if (job === 'all' || job === 'trends') {
      // city_poi_trends is a materialized view created earlier
      const { error } = await admin.rpc('refresh_city_poi_trends' as any);
      ran.trends = error ? `skipped: ${error.message}` : 'ok';
    }
    if (job === 'all' || job === 'cache_cleanup') {
      const { error, count } = await admin
        .from('route_cache')
        .delete({ count: 'exact' })
        .lt('expires_at', new Date().toISOString());
      ran.cache_cleanup = error ? `error: ${error.message}` : `deleted ${count ?? 0}`;
    }
  } catch (e) {
    ran.fatal = (e as Error).message;
  }

  console.log(`[maintenance] job=${job} ${Date.now() - t0}ms`, ran);
  return new Response(JSON.stringify({ ok: true, ms: Date.now() - t0, ran }), {
    status: 200,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});
