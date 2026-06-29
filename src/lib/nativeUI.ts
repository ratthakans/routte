// Native (Capacitor) UI bootstrap — fixes content overlapping the iOS/Android
// status bar. No-op on the web.
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';

export async function configureStatusBar(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    // Inset the webview below the status bar so headers/content no longer
    // sit under the clock, battery, and notch.
    await StatusBar.setOverlaysWebView({ overlay: false });
    // Routte is dark-themed → Style.Dark renders white status-bar text/icons.
    await StatusBar.setStyle({ style: Style.Dark });
    // Android: match the near-black app background (#080a0e ≈ hsl(222 30% 4%)).
    // iOS ignores this; the try/catch keeps it safe either way.
    await StatusBar.setBackgroundColor({ color: '#080a0e' });
  } catch {
    /* StatusBar plugin unavailable — ignore */
  }
}
