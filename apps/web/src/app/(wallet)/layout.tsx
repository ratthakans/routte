import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '../globals.css';

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#0a0a0a', colorScheme: 'dark light' };
// The wallet URL is a secret (the token): never indexed, never sent on as a Referer.
export const metadata: Metadata = {
  metadataBase: new URL('https://routte.to'),
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
  manifest: '/site.webmanifest',
  icons: { icon: '/favicon.ico' },
  itunes: { appId: '6792790230' },
};

export default function WalletRootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <link rel="preload" href="/fonts/SpaceGrotesk-normal-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/InterTight-normal-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="stylesheet" href="/fonts.css" />
      </head>
      <body>{children}</body>
    </html>
  );
}
