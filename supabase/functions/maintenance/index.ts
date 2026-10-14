// Maintenance jobs: refresh materialized views + clear out expired rows.
// Run daily by pg_cron (`maintenance-daily`, see the review_fixes migration)
// with the internal secret in x-maint-secret. Guarded so the public endpoint
// can't be used to spam matview refreshes / deletes (DB-load abuse).
// Reuses the internal PUSH_SECRET.
//   ?job=all (default) | poi_quality | trends | cache_cleanup
// cache_cleanup: expired route_cache and discover_cache, rate_limits idle
// for a day, and member QR tokens (redemption_tokens) a day past expiry.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { hasSecret } from '../_shared/auth.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  if (!hasSecret(req, 'x-maint-secret', 'PUSH_SECRET')) {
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
      const now = new Date().toISOString();
      const dayAgo = new Date(Date.now() - 86400_000).toISOString();
      const del = async (table: string, col: string, before: string) => {
        const { error, count } = await admin.from(table).delete({ count: 'exact' }).lt(col, before);
        return error ? `error: ${error.message}` : `deleted ${count ?? 0}`;
      };
      ran.cache_cleanup = await del('route_cache', 'expires_at', now);
      ran.discover_cache = await del('discover_cache', 'expires_at', now);
      // A window older than a day can't still be limiting anyone.
      ran.rate_limits = await del('rate_limits', 'window_start', dayAgo);
      // Single-use QR tokens live minutes; a day past expiry they are only noise.
      ran.redemption_tokens = await del('redemption_tokens', 'expires_at', dayAgo);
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
