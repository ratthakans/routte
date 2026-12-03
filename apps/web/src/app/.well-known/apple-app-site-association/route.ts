import { BUNDLE_ID } from '@/web/appStore';

// Universal Links, as agreed with routte-app. Apple fetches this over HTTPS with no redirect and wants JSON
// (no file extension). Only the wallet link from the purchase email opens in the app; the sales page
// (/pass/:slug) stays web-only. The wallet path keeps its shape: the Flutter app routes /pass/w/:token.
const TEAM_ID = 'MYNF6Z8PY6';

export const dynamic = 'force-static';

export function GET() {
  const body = {
    applinks: {
      details: [{
        appIDs: [`${TEAM_ID}.${BUNDLE_ID}`],
        components: [{ '/': '/pass/w/*' }, { '/': '/th/pass/w/*' }, { '/': '/en/pass/w/*' }],
      }],
    },
  };
  return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' } });
}
