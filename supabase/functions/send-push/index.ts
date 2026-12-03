// Send a push to all of a user's devices.
//
// Routed per platform, because the two stores speak different protocols and we
// only have the SDK for one of them:
//   android → FCM HTTP v1 (Capacitor's push plugin yields real FCM tokens there)
//   ios     → APNs directly
//
// iOS has to go direct. @capacitor/push-notifications on iOS registers with
// APNs and hands back a raw APNs device token; turning that into an FCM token
// would mean adding the Firebase iOS SDK and a GoogleService-Info.plist, and
// FCM rejects an APNs token outright. Sending straight to APNs needs no native
// dependency at all — just a .p8 auth key — so the iOS build stays untouched.
//
// Config: PUSH_SECRET (shared secret matching the DB trigger)
//         FCM_SERVICE_ACCOUNT  — Android
//         APNS_KEY_ID, APNS_TEAM_ID, APNS_PRIVATE_KEY, APNS_BUNDLE_ID — iOS
import { createClient } from 'npm:@supabase/supabase-js@2';
import { hasSecret } from '../_shared/auth.ts';

const b64url = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = ''; for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
};
const b64urlStr = (str: string) => b64url(new TextEncoder().encode(str));

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const body = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const bin = atob(body);
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return buf.buffer;
}

// ── Android / FCM ──────────────────────────────────────────────────────────
async function fcmAccessToken(sa: any): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const claim = {
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now, exp: now + 3600,
  };
  const unsigned = `${b64urlStr(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64urlStr(JSON.stringify(claim))}`;
  const key = await crypto.subtle.importKey(
    'pkcs8', pemToArrayBuffer(sa.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'],
  );
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${unsigned}.${b64url(sig)}`,
  });
  return (await res.json()).access_token;
}

// ── iOS / APNs ─────────────────────────────────────────────────────────────
/** ES256 provider token. Apple accepts these for up to an hour. */
async function apnsJwt(keyId: string, teamId: string, privateKeyPem: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64urlStr(JSON.stringify({ alg: 'ES256', kid: keyId }))}.${b64urlStr(JSON.stringify({ iss: teamId, iat: now }))}`;
  const key = await crypto.subtle.importKey(
    'pkcs8', pemToArrayBuffer(privateKeyPem),
    { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'],
  );
  // WebCrypto returns the raw r||s pair, which is exactly what JWS wants.
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(unsigned));
  return `${unsigned}.${b64url(sig)}`;
}

const APNS_HOSTS = ['https://api.push.apple.com', 'https://api.sandbox.push.apple.com'];

/**
 * Returns 'sent' | 'stale' | 'failed'.
 *
 * A token minted by a development build only exists in the sandbox, and a
 * TestFlight/App Store one only in production — the same app, the same user,
 * a different environment. Rather than making that a config flag someone has
 * to remember to flip (and silently lose every push when they don't), try
 * production and fall back to sandbox on the BadDeviceToken that says
 * "right token, wrong environment".
 */
async function apnsSend(
  jwt: string, bundleId: string, deviceToken: string, title: string, body: string,
): Promise<'sent' | 'stale' | 'failed'> {
  const payload = JSON.stringify({ aps: { alert: { title, body }, sound: 'default' } });
  let lastReason = '';

  for (const host of APNS_HOSTS) {
    const res = await fetch(`${host}/3/device/${deviceToken}`, {
      method: 'POST',
      headers: {
        authorization: `bearer ${jwt}`,
        'apns-topic': bundleId,
        'apns-push-type': 'alert',
        'apns-priority': '10',
        'content-type': 'application/json',
      },
      body: payload,
    });
    if (res.ok) return 'sent';

    const text = await res.text();
    lastReason = `${res.status} ${text}`;
    // The device uninstalled or the token was reissued — drop it either way.
    if (res.status === 410 || text.includes('Unregistered')) return 'stale';
    // Wrong environment: worth trying the other host. Anything else is real.
    if (!text.includes('BadDeviceToken')) break;
  }

  console.error('apns send failed', lastReason);
  return 'failed';
}

Deno.serve(async (req) => {
  try {
    // Fails closed: an unset PUSH_SECRET rejects (it used to accept a request
    // with no header when both sides were undefined).
    if (!hasSecret(req, 'x-push-secret', 'PUSH_SECRET')) {
      return new Response('forbidden', { status: 403 });
    }

    const { user_id, title, body, app } = await req.json();
    if (!user_id) return new Response('user_id required', { status: 400 });

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    // `app` ('member' | 'merchant') limits the push to that app's devices; omitted = every device (as before).
    let tq = admin.from('device_tokens').select('token, platform').eq('user_id', user_id);
    if (app === 'member' || app === 'merchant') tq = tq.eq('app', app);
    const { data: tokens, error } = await tq;
    if (error) {
      console.error('device_tokens read failed', error.message);
      return new Response(JSON.stringify({ sent: 0, error: 'lookup_failed' }), { status: 200 });
    }
    if (!tokens?.length) return new Response(JSON.stringify({ sent: 0 }), { status: 200 });

    const ios = tokens.filter((t: any) => t.platform === 'ios');
    const rest = tokens.filter((t: any) => t.platform !== 'ios');
    const stale: string[] = [];
    let sent = 0;

    // iOS
    if (ios.length) {
      const keyId = Deno.env.get('APNS_KEY_ID');
      const teamId = Deno.env.get('APNS_TEAM_ID');
      const pk = Deno.env.get('APNS_PRIVATE_KEY');
      const bundleId = (app === 'merchant' ? Deno.env.get('APNS_BUNDLE_ID_MERCHANT') : null) ?? Deno.env.get('APNS_BUNDLE_ID') ?? 'to.routte.app';
      if (!keyId || !teamId || !pk) {
        // Loudly, not silently: an unconfigured APNs is why a member's phone
        // stays quiet while a merchant waits at the counter.
        console.error(`APNs not configured — skipped ${ios.length} iOS device(s)`);
      } else {
        const jwt = await apnsJwt(keyId, teamId, pk);
        for (const t of ios) {
          const r = await apnsSend(jwt, bundleId, (t as any).token, title, body);
          if (r === 'sent') sent++;
          else if (r === 'stale') stale.push((t as any).token);
        }
      }
    }

    // Android and anything else
    if (rest.length) {
      const saRaw = Deno.env.get('FCM_SERVICE_ACCOUNT');
      if (!saRaw) {
        console.error(`FCM not configured — skipped ${rest.length} device(s)`);
      } else {
        const sa = JSON.parse(saRaw);
        const at = await fcmAccessToken(sa);
        for (const t of rest) {
          const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${at}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: { token: (t as any).token, notification: { title, body } } }),
          });
          if (res.ok) sent++;
          else if (res.status === 404) stale.push((t as any).token);
          else console.error('fcm send failed', res.status, (await res.text()).slice(0, 200));
        }
      }
    }

    if (stale.length) await admin.from('device_tokens').delete().in('token', stale);
    return new Response(JSON.stringify({ sent, stale: stale.length }), { status: 200 });
  } catch (e) {
    console.error('send-push threw', String(e));
    return new Response('error', { status: 500 });
  }
});
