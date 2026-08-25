// Open a URL outside the app, from a Capacitor webview.
//
// `window.open(url, '_blank')` is the obvious call and does nothing on device.
// The webview is served from https://localhost (capacitor.config.ts sets
// iosScheme: 'https' so the Supabase session survives a relaunch), and a _blank
// window opened from that origin is created but never presented — no error, no
// navigation, nothing at all. Every external link in the app was written this
// way, so on iOS the Maps button, the booking links and the affiliate chips
// were all dead in the same silent manner.
//
// @capacitor/browser is the path this app already proves out for Stripe
// checkout. It hands iOS the URL properly, and for a Google Maps link the
// system's own "open in the app" affordance appears on top of the page.
import { Capacitor } from '@capacitor/core';

export async function openExternal(url: string, features = 'noopener,noreferrer'): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    window.open(url, '_blank', features);
    return;
  }
  const { Browser } = await import('@capacitor/browser');
  await Browser.open({ url });
}
