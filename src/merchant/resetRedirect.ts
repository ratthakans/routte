import { Capacitor } from '@capacitor/core';

// Reset links open in the browser, not the app, so they must point at the web
// origin: on device the webview's own origin is not a place an email can reach.
export const resetRedirect = () =>
  Capacitor.isNativePlatform() || !/^https?:$/.test(window.location.protocol)
    ? 'https://partner.routte.to/?reset=1'
    : `${window.location.origin}/?reset=1`;
