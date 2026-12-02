import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { Apple, Play, ArrowLeft, Smartphone } from 'lucide-react';
import PageMeta from '@/components/seo/PageMeta';

/** Shown on the web browser for any in-app screen — Routte runs on the app only.
 *  Marketing pages (landing, /data, legal) stay open; everything else lands here. */
const AppOnlyWall = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col items-center justify-center px-6 text-center">
      <PageMeta path={pathname} title={`${t('walls.appOnly')} | Routte`} description={t('site.wall.body')} noindex />
      <div className="w-16 h-16 rounded-2xl bg-gradient-accent text-accent-foreground flex items-center justify-center mb-5">
        <Smartphone className="w-7 h-7" />
      </div>
      <h1 className="text-2xl font-display font-bold tracking-tight">{t('walls.appOnly')}</h1>
      <p className="mt-3 text-sm text-muted-foreground max-w-xs">
        {t('site.wall.body')}
      </p>
      <div className="mt-7 flex flex-col gap-2 w-full max-w-[260px]">
        <div className="flex items-center justify-center gap-2 h-12 rounded-2xl bg-foreground/10 border border-border text-muted-foreground text-sm font-semibold">
          <Apple className="w-4 h-4" /> App Store <span className="text-[10px] font-mono-data uppercase tracking-wider text-accent">{t('site.wall.soon')}</span>
        </div>
        <div className="flex items-center justify-center gap-2 h-12 rounded-2xl bg-foreground/10 border border-border text-muted-foreground text-sm font-semibold">
          <Play className="w-4 h-4" /> Google Play <span className="text-[10px] font-mono-data uppercase tracking-wider text-accent">{t('site.wall.soon')}</span>
        </div>
        <button onClick={() => navigate({ pathname: '/', hash: '#routte-100' })} className="h-12 rounded-2xl bg-gradient-accent text-accent-foreground text-sm font-bold">
          {t('site.wall.join')}
        </button>
        <button onClick={() => navigate('/')} className="mt-1 inline-flex items-center justify-center gap-1.5 h-11 text-[13px] text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-3.5 h-3.5" /> {t('site.wall.back')}
        </button>
      </div>
    </div>
  );
};

export default AppOnlyWall;
