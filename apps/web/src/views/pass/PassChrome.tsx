'use client';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { setLanguage } from '@/i18n';
import { Loader2, WifiOff } from 'lucide-react';
import { useLang } from './useLang';
import ResendLinkForm from './ResendLinkForm';

/** Top bar shared by every pass screen: logo + TH/EN switch. The logo is a plain link: `/` redirects to the visitor's language. */
export const PassHeader = ({ right }: { right?: ReactNode }) => {
  const lang = useLang();
  return (
    <header className="sticky top-0 z-30 backdrop-blur-xl bg-background/75 border-b border-border/50 pt-[env(safe-area-inset-top)]">
      <div className="max-w-xl mx-auto flex items-center justify-between px-5 h-14">
        <a href="/" className="font-logo text-lg inline-flex items-center h-11">ROUTTE</a>
        <div className="flex items-center gap-3">
          {right}
          <div className="flex items-center gap-0.5 p-0.5 rounded-full border border-border surface-2">
            {(['th', 'en', 'zh'] as const).map((l) => (
              <button key={l} onClick={() => setLanguage(l)} lang={l === 'zh' ? 'zh-Hans' : undefined} aria-pressed={lang === l}
                className={`px-3 h-9 rounded-full text-xs font-bold transition-colors ${lang === l ? 'bg-gradient-accent text-accent-foreground' : 'text-muted-foreground'}`}>
                {l === 'zh' ? '中文' : l.toUpperCase()}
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

/** A full-page message with a way out: not found, offline, closed. */
export const PassMessage = ({ title, body, action }: { title: string; body: string; action?: ReactNode }) => (
  <div className="min-h-dvh bg-background text-foreground flex flex-col items-center justify-center px-6 text-center">
    <h1 className="text-2xl font-display font-bold">{title}</h1>
    <p className="mt-2 text-sm text-muted-foreground max-w-xs">{body}</p>
    <div className="mt-6 flex flex-col gap-3 items-center">{action}</div>
  </div>
);

export const PassNotFound = ({ lostLink = false }: { lostLink?: boolean }) => {
  const { t } = useTranslation();
  return <PassMessage title={t('pass.common.notFoundTitle')} body={t('pass.common.notFoundBody')}
    action={<>{lostLink && <div className="w-full max-w-xs text-left"><h2 className="font-display font-bold mb-2 text-center">{t('pass.lost.title')}</h2><ResendLinkForm /></div>}<a href="/" className="h-12 px-6 rounded-2xl border border-border surface-2 text-sm font-bold inline-flex items-center">{t('pass.common.home')}</a></>} />;
};

/** Shown instead of "not found" when the request itself failed — a pass must never look lost because the signal dropped. */
export const PassOffline = ({ onRetry }: { onRetry: () => void }) => {
  const { t } = useTranslation();
  return <PassMessage title={t('pass.common.offlineTitle')} body={t('pass.common.offlineBody')}
    action={<button onClick={onRetry} className="h-12 px-6 rounded-2xl bg-gradient-accent text-accent-foreground text-sm font-bold inline-flex items-center gap-2"><WifiOff className="w-4 h-4" /> {t('pass.common.tryAgain')}</button>} />;
};
