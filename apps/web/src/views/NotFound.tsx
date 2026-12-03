'use client';
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Ticket } from 'lucide-react';
import { useWeb } from '@/compat/context';
import PageMeta from '@/components/seo/PageMeta';

/** The 404: a designed page in the visitor's language with a way out — the Route Passes, or help. */
const NotFound = () => {
  const { t } = useTranslation();
  const { lang } = useWeb();
  const location = useLocation();
  const site = lang === 'th' ? 'th' : 'en'; // the home and support pages exist in Thai and English

  useEffect(() => {
    console.error('404 Error: User attempted to access non-existent route:', location.pathname);
  }, [location.pathname]);

  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col items-center justify-center px-6 text-center">
      <PageMeta path={location.pathname} title={`${t('system.notFound')} | Routte`} description={t('system.notFoundBody')} noindex />
      <a href={`/${site}`} className="font-logo text-lg inline-flex items-center h-11">ROUTTE</a>
      <p className="mt-6 font-mono-data text-xs text-accent">404</p>
      <h1 className="mt-2 text-3xl font-display font-bold">{t('system.notFound')}</h1>
      <p className="mt-3 text-sm text-muted-foreground max-w-xs">{t('system.notFoundBody')}</p>
      <a href={`/${site}#routes`} className="mt-8 h-14 px-6 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm inline-flex items-center gap-2 glow-accent">
        <Ticket className="w-4 h-4" /> {t('system.seePasses')}
      </a>
      <a href={`/${site}/support`} className="mt-3 h-11 inline-flex items-center text-sm text-muted-foreground underline underline-offset-4">{t('system.support')}</a>
    </div>
  );
};

export default NotFound;
