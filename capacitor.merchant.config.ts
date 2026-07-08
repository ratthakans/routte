import type { CapacitorConfig } from '@capacitor/cli';

// Routte Merchant — native app (own bundle id, separate from the member app).
const config: CapacitorConfig = {
  appId: 'to.routte.merchant',
  appName: 'Routte Merchant',
  webDir: 'dist-merchant',
};

export default config;
