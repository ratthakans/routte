// Pass wallet links. The raw token is a 32-byte secret; the database keeps its
// sha256 (lookups) and an AES-GCM copy under PASS_TOKEN_KEY (so the webhook
// can email the link after payment). A database leak alone opens no wallet.
const enc = new TextEncoder();
const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));

export function newToken(): string {
  return b64url(crypto.getRandomValues(new Uint8Array(32)));
}

export async function sha256Hex(s: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)));
  return [...d].map((x) => x.toString(16).padStart(2, '0')).join('');
}

async function key(): Promise<CryptoKey> {
  const raw = Deno.env.get('PASS_TOKEN_KEY');
  if (!raw) throw new Error('PASS_TOKEN_KEY not set');
  return crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode(raw)), 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function sealToken(token: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(), enc.encode(token)));
  return `${b64url(iv)}.${b64url(ct)}`;
}

export async function openToken(sealed: string): Promise<string> {
  const [iv, ct] = sealed.split('.');
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64url(iv) }, await key(), unb64url(ct));
  return new TextDecoder().decode(pt);
}
