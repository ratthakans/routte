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

  // Implicit flow: tokens arrive in the URL fragment.
  const hash = parsed.hash.startsWith('#') ? parsed.hash.slice(1) : parsed.hash;
  const hashParams = new URLSearchParams(hash);
  const access_token = hashParams.get('access_token');
  const refresh_token = hashParams.get('refresh_token');
  if (access_token && refresh_token) {
    await supabase.auth.setSession({ access_token, refresh_token });
    return route;
  }

  // PKCE flow: an authorization code arrives in the query string.
  const code = parsed.searchParams.get('code');
  if (code) {
    await supabase.auth.exchangeCodeForSession(code);
    return route;
  }

  return null;
}
