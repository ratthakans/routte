// Native (Capacitor) auth helpers.
//
// On the web, auth providers redirect to https://<origin>/<path> and the
// Supabase client picks the session up from the URL automatically.
//
// Inside a native webview the origin is https://localhost, which a provider
// (email link, OAuth broker) cannot reopen. Instead we redirect to a custom
// URL scheme — routte://<path> — registered with iOS/Android. The OS hands
// that URL back to the app via a deep-link event, and we establish the
// session from the tokens the provider appended to it.
import { Capacitor } from '@capacitor/core';
import { supabase } from '@/integrations/supabase/client';

// Must match the scheme registered in ios/App/App/Info.plist (CFBundleURLTypes)
// and android/app/src/main/AndroidManifest.xml (intent-filter).
export const APP_SCHEME = 'routte';

export const isNative = () => Capacitor.isNativePlatform();

/**
 * Build the redirect URL handed to an auth provider.
 *  - web    -> https://<origin><path>      (e.g. https://routte.to/home)
 *  - native -> routte://<path-without-slash> (e.g. routte://home)
 */
export function authRedirectUrl(path: string): string {
  const clean = path.startsWith('/') ? path.slice(1) : path;
  if (isNative()) return `${APP_SCHEME}://${clean}`;
  return `${window.location.origin}/${clean}`;
}

/**
 * Given an incoming deep-link URL (routte://home#access_token=...), establish
 * the Supabase session if auth tokens are present, then return the in-app
 * route to navigate to (e.g. "/home"). Returns null if it isn't an auth link.
 * Throws if the link carried a code the server would not exchange.
 */
export async function completeSessionFromUrl(url: string): Promise<string | null> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }

  // routte://home/sub  -> host="home", pathname="/sub"  -> "/home/sub"
  const route = `/${parsed.host}${parsed.pathname}`.replace(/\/+$/, '') || '/home';

  // PKCE only: an authorization code in the query string, exchanged against
  // the locally-stored verifier. We deliberately do NOT accept raw tokens in
  // the fragment — any app could craft routte://home#access_token=... and
  // silently sign the victim into an attacker's session.
  const code = parsed.searchParams.get('code');
  if (code) {
    // An expired or already-used link answers with an error rather than a
    // throw. Ignoring it routed the member on to a screen that bounced them
    // straight back to sign-in with no word as to why; throwing lets the
    // deep-link handler say so.
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw error;
    return route;
  }

  return null;
}
