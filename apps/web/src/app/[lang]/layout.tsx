import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '../globals.css';
import Analytics from '@/web/Analytics';
import { APP_LIVE } from '@/web/flags';
import '@/web/web.css';

// No `dynamicParams = false` here: it would also forbid the pass route pages' runtime slugs. Every fixed page sets its own; the dynamic
// pass page validates `lang` itself.
export const generateStaticParams = () => [{ lang: 'th' }, { lang: 'en' }, { lang: 'zh' }]; // zh: pass pages only

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#0a0a0a', colorScheme: 'dark light' };
export const metadata: Metadata = {
  metadataBase: new URL('https://routte.to'),
  manifest: '/site.webmanifest',
  authors: [{ name: 'ROUTTE' }],
  referrer: 'strict-origin-when-cross-origin',
  formatDetection: { telephone: false },
  icons: { icon: '/favicon.ico' },
  // Smart App Banner on iPhone Safari: only once app 2.0 is in the store (NEXT_PUBLIC_APP_LIVE=on); until then it would send
  // paying guests to the gated 1.0 app.
  ...(APP_LIVE ? { itunes: { appId: '6792790230' } } : {}),
};

// Same boot as the Vite site: enables the scroll-reveal styling before first paint and applies a saved light theme.
const BOOT = "document.documentElement.classList.add('js');try{if(localStorage.getItem('routte-theme')==='light'){document.documentElement.classList.remove('dark');document.documentElement.classList.add('light')}}catch(e){}";

export default async function RootLayout({ children, params }: { children: ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  return (
    <html lang={lang === 'zh' ? 'zh-Hans' : lang} className="dark" suppressHydrationWarning>
      <head>
        <link rel="preload" href="/fonts/SpaceGrotesk-normal-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/InterTight-normal-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="stylesheet" href="/fonts.css" />
        <script dangerouslySetInnerHTML={{ __html: BOOT }} />
      </head>
      <body>{children}<Analytics /></body>
    </html>
  );
}
