// Send a push to all of a user's devices via FCM HTTP v1.
// Called by the DB trigger (x-push-secret) or admin. verify_jwt=false.
// Config: FCM_SERVICE_ACCOUNT (the full Firebase service-account JSON),
//         PUSH_SECRET (shared secret matching the DB trigger).
import { createClient } from 'npm:@supabase/supabase-js@2';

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

async function accessToken(sa: any): Promise<string> {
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
  const jwt = `${unsigned}.${b64url(sig)}`;
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}`,
  });
  return (await res.json()).access_token;
}

Deno.serve(async (req) => {
  try {
    if (req.headers.get('x-push-secret') !== Deno.env.get('PUSH_SECRET')) {
      return new Response('forbidden', { status: 403 });
    }
    const saRaw = Deno.env.get('FCM_SERVICE_ACCOUNT');
    if (!saRaw) return new Response(JSON.stringify({ configured: false }), { status: 200 });
    const sa = JSON.parse(saRaw);

    const { user_id, title, body } = await req.json();
    if (!user_id) return new Response('user_id required', { status: 400 });

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: tokens } = await admin.from('device_tokens').select('token').eq('user_id', user_id);
    if (!tokens?.length) return new Response(JSON.stringify({ sent: 0 }), { status: 200 });

    const token = await accessToken(sa);
    let sent = 0;
    for (const t of tokens) {
      const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: { token: t.token, notification: { title, body } } }),
      });
      if (res.ok) sent++;
      else if (res.status === 404) await admin.from('device_tokens').delete().eq('token', t.token); // stale
    }
    return new Response(JSON.stringify({ sent }), { status: 200 });
  } catch (e) {
    return new Response((e as Error).message, { status: 500 });
  }
});
