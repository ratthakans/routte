import { BUNDLE_ID } from '@/web/appStore';

// Universal Links. Apple fetches this over HTTPS with no redirect and expects JSON (no file extension).
//
// TODO(routte-app): confirm the paths the Flutter app handles, and set APPLE_TEAM_ID on the Vercel project
// (Apple Developer → Membership → Team ID). Until it is set the file lists a placeholder and links won't open the app.
// Defaults: the pass wallet link from the purchase email, and shared route links.
const PATHS = (process.env.AASA_PATHS ?? '/pass/w/*,/r/*').split(',').map((p) => p.trim()).filter(Boolean);

export const dynamic = 'force-static';

export function GET() {
  const team = process.env.APPLE_TEAM_ID || 'TEAMID_TODO';
  const body = {
    applinks: { details: [{ appIDs: [`${team}.${BUNDLE_ID}`], components: PATHS.map((p) => ({ '/': p })) }] },
    webcredentials: { apps: [`${team}.${BUNDLE_ID}`] },
  };
  return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' } });
}
