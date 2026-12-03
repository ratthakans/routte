'use client';
import { Smartphone } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useWeb } from '@/compat/context';
import { APP_LIVE } from '@/web/flags';

// The Flutter app registers routte://pass/w/<token> (routte-app PR #46).
const SCHEME = 'routte://pass/w/';

/** "Open in app": tries the app's URL scheme; if the app isn't installed the page stays visible, so after a beat go to the download page. */
const OpenInApp = ({ token }: { token: string }) => {
  const { t } = useTranslation();
  const { lang } = useWeb();
  if (!APP_LIVE) return null; // hidden until app 2.0 is in the store
  const open = () => {
    window.location.href = `${SCHEME}${encodeURIComponent(token)}`;
    window.setTimeout(() => { if (document.visibilityState === 'visible') window.location.href = `/${lang}/app`; }, 1600);
  };
  return (
    <button onClick={open} className="mt-4 h-11 px-4 rounded-2xl border border-border surface-2 text-sm font-bold inline-flex items-center gap-2">
      <Smartphone className="w-4 h-4 text-accent" /> {t('getapp.openInApp')}
    </button>
  );
};

export default OpenInApp;
