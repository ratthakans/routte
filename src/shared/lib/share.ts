// Share text/links via the OS share sheet. Uses @capacitor/share on native
// (reliable in the webview, where navigator.share is flaky), Web Share on the
// web, and clipboard as a final fallback.
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';

export async function shareContent(opts: { title?: string; text?: string; url?: string }): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    try {
      await Share.share({ title: opts.title, text: opts.text, url: opts.url, dialogTitle: opts.title });
      return true;
    } catch { return false; }
  }
  const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
  if (nav.share) {
    try { await nav.share({ title: opts.title, text: opts.text, url: opts.url }); return true; }
    catch { return false; }
  }
  try {
    await navigator.clipboard.writeText([opts.text, opts.url].filter(Boolean).join(' '));
    return true;
  } catch { return false; }
}
