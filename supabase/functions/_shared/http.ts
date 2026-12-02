// One response shape for the edge functions: JSON, CORS, and errors as
// { error, code }. New functions use this; older ones move over as they're touched.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';

export { corsHeaders };

export const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

export const fail = (code: string, status = 400, error?: string): Response =>
  json({ error: error ?? code, code }, status);

export const preflight = (req: Request): Response | null =>
  req.method === 'OPTIONS' ? new Response('ok', { headers: corsHeaders }) : null;
