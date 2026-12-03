import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '../globals.css';
import '@/web/web.css';
import Analytics from '@/web/Analytics';
import { APP_LIVE } from '@/web/flags';

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#0a0a0a', colorScheme: 'dark light' };
// The wallet URL is a secret (the token): never indexed, never sent on as a Referer.
export const metadata: Metadata = {
  metadataBase: new URL('https://routte.to'),
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
  manifest: '/site.webmanifest',
  icons: { icon: '/favicon.ico' },
};

// Smart App Banner with app-argument = the https wallet URL (it carries the token, so it is set from the address bar before Safari reads it).
const BANNER = "var m=document.createElement('meta');m.name='apple-itunes-app';m.content='app-id=6792790230, app-argument='+location.href;document.head.appendChild(m)";

export default function WalletRootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <link rel="preload" href="/fonts/SpaceGrotesk-normal-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/InterTight-normal-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="stylesheet" href="/fonts.css" />
        {APP_LIVE && <script dangerouslySetInnerHTML={{ __html: BANNER }} />}
      </head>
      <body>{children}<Analytics /></body>
    </html>
  );
}
