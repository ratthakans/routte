import type { CapacitorConfig } from '@capacitor/cli';

// Routte Merchant — native app (own bundle id, separate from the member app).
// Mirrors the member config's https webview scheme so the origin (and the
// Supabase session in localStorage) stays stable across launches.
// NOTE: switching an already-installed app to https changes the webview
// origin once — the merchant will need to sign in again after the next
// native install picks this up.
const config: CapacitorConfig = {
  appId: 'to.routte.merchant',
  appName: 'Routte Merchant',
  webDir: 'dist-merchant',
  server: {
    androidScheme: 'https',
    iosScheme: 'https',
  },
};

export default config;
