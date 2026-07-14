import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import MerchantApp from './MerchantApp';
import { configureStatusBar } from '@/lib/nativeUI';
import '../index.css';
import '../i18n';

document.documentElement.classList.add('dark');
document.documentElement.classList.remove('light');

// Native: white status-bar icons on the dark app (CSS safe-area insets do the spacing).
configureStatusBar();

createRoot(document.getElementById('root')!).render(<MerchantApp />);

// Service worker is a WEB/PWA-only concern. Inside the Capacitor webview it
// intercepts navigations/asset fetches on the capacitor:// scheme and breaks
// chunk loading → blank white screen. So register it only on the web, and
// actively unregister any SW that a previous build left controlling a native
// webview.
if ('serviceWorker' in navigator) {
  if (Capacitor.isNativePlatform()) {
    navigator.serviceWorker.getRegistrations()
      .then((regs) => regs.forEach((r) => r.unregister()))
      .catch(() => {});
  } else {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/merchant-sw.js').catch(() => {});
    });
  }
}
