import { FlaskConical } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useRouteStore } from '@/stores/useRouteStore';
import { haptic } from '@/lib/haptic';

// The sample catalogue is fictional. Every place it reaches says so: a banner
// where a screen starts, a chip on each venue. Wording is plain on purpose —
// "not real, can't go" — because a member who walks to a made-up address has
// been misled, however good the preview looked.

// `shared` is the public link page: no account, no store, so no "use real" switch.
// `compact` is one line — label and the switch — for screens where the banner
// would push the page's one job below the fold (Home). The full sentence stays
// on Explore and the route.
export const SampleBanner = ({ variant = 'home', className = '', compact = false }: { variant?: 'home' | 'explore' | 'route' | 'shared'; className?: string; compact?: boolean }) => {
  const { t } = useTranslation();
  const setOptOut = useRouteStore((s) => s.setPreviewOptOut);
  const useReal = () => {
    haptic('light');
    useRouteStore.getState().clearCurrentRoute?.();
    setOptOut(true);
    toast.success(t('sample.switchedReal'));
  };
  if (compact && variant !== 'shared') {
    return (
      <div className={`rounded-2xl border border-amber-400/40 bg-amber-400/10 pl-3.5 pr-1 flex items-center justify-between gap-2 ${className}`}>
        <div className="flex items-center gap-1.5 text-[12px] font-bold text-amber-300 min-w-0">
          <FlaskConical className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">{t('sample.title')}</span>
        </div>
        <button onClick={useReal} className="h-11 px-2.5 shrink-0 text-[12px] font-bold text-accent underline underline-offset-2">
          {t('sample.useReal')}
        </button>
      </div>
    );
  }
  return (
    <div className={`rounded-2xl border border-amber-400/40 bg-amber-400/10 px-3.5 py-3 ${className}`}>
      <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
        <FlaskConical className="w-3.5 h-3.5" /> {t('sample.title')}
      </div>
      <p className="mt-1 text-[12px] leading-relaxed text-foreground/90">{t(`sample.body.${variant}`)}</p>
      {variant !== 'shared' && (
        <button onClick={useReal} className="mt-1.5 text-[12px] font-bold text-accent underline underline-offset-2">
          {t('sample.useReal')}
        </button>
      )}
    </div>
  );
};

export const SampleChip = ({ className = '' }: { className?: string }) => {
  const { t } = useTranslation();
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/90 text-[10px] font-bold text-background ${className}`}>
      <FlaskConical className="w-3 h-3" /> {t('sample.chip')}
    </span>
  );
};
