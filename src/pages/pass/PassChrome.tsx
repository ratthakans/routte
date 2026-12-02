import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { setLanguage } from '@/i18n';
import { Loader2 } from 'lucide-react';
import { passLink } from '@/lib/pass';
import { useLang } from './useLang';

/** Top bar shared by every pass screen: logo + TH/EN switch. */
export const PassHeader = ({ right }: { right?: ReactNode }) => {
  const lang = useLang();
  return (
    <header className="sticky top-0 z-30 backdrop-blur-xl bg-background/75 border-b border-border/50">
      <div className="max-w-xl mx-auto flex items-center justify-between px-5 h-14">
        <Link to={passLink('/')} className="font-logo text-lg">ROUTTE</Link>
        <div className="flex items-center gap-3">
          {right}
          <div className="flex items-center gap-0.5 p-0.5 rounded-full border border-border surface-2">
            {(['th', 'en'] as const).map((l) => (
              <button key={l} onClick={() => setLanguage(l)} aria-pressed={lang === l}
                className={`px-2.5 h-7 rounded-full text-[11px] font-bold transition-colors ${lang === l ? 'bg-gradient-accent text-accent-foreground' : 'text-muted-foreground'}`}>
                {l.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </div>
    </header>
  );
};

export const PassLoading = () => (
  <div className="min-h-dvh bg-background flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-accent" /></div>
);

export const PassNotFound = () => {
  const { t } = useTranslation();
  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col items-center justify-center px-6 text-center">
      <h1 className="text-2xl font-display font-bold">{t('pass.common.notFoundTitle')}</h1>
      <p className="mt-2 text-sm text-muted-foreground max-w-xs">{t('pass.common.notFoundBody')}</p>
      <Link to="/" className="mt-6 h-11 px-5 rounded-2xl border border-border surface-2 text-sm font-bold inline-flex items-center">{t('pass.common.home')}</Link>
    </div>
  );
};
