import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'to.routte.app',
  appName: 'Routte',
  // Vite builds the web assets into ./dist
  webDir: 'dist',
  // iOS native scheme. Keeping it as https://localhost keeps the webview
  // origin stable so localStorage (Supabase session) persists across launches.
  ios: {
    scheme: 'Routte',
  },
  server: {
    // Native webview origin. Supabase + edge functions send
    // Access-Control-Allow-Origin: *, so these origins are accepted as-is.
    androidScheme: 'https',
    iosScheme: 'https',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: '#080a0e',
      showSpinner: false,
      androidScaleType: 'CENTER_CROP',
      splashImmersive: true,
    },
  },
};

export default config;
