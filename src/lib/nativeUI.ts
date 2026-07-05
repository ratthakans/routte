// Native (Capacitor) UI bootstrap — fixes content overlapping the iOS/Android
// status bar. No-op on the web.
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';

export async function configureStatusBar(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    // Overlay the webview (full-bleed); CSS env(safe-area-inset-*) does the
    // insetting. Deterministic — no first-paint flash, and it tracks tall
    // status bars (in-call, recording) that a fixed native inset would miss.
    await StatusBar.setOverlaysWebView({ overlay: true });
    // Routte is dark-themed → Style.Dark renders white status-bar text/icons.
    await StatusBar.setStyle({ style: Style.Dark });
    // Android: paint the status-bar area to match the near-black app background.
    await StatusBar.setBackgroundColor({ color: '#080a0e' });
  } catch {
    /* StatusBar plugin unavailable — ignore */
  }
}
