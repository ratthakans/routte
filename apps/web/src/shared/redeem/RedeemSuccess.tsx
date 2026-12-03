'use client';
import { X, Share2, Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { shareContent } from '@/shared/lib/share';

export interface RedemptionWin {
  n: number;        // which stop (1-based)
  total: number;    // stops on the pass
  menu: string;     // what was served
  venue: string;
}

/** After a stop is confirmed: pass wording (no "perk" or "saved"), and a share that carries the route page's URL
 *  (with the buyer's partner ref, so a friend's purchase is attributed). Web counterpart of the app's RedeemSuccess. */
export default function RedeemSuccess({ win, onClose, shareUrl, onShare }: {
  win: RedemptionWin | null;
  onClose: () => void;
  shareUrl: string;
  onShare?: (shared: boolean) => void;
}) {
  const { t } = useTranslation();
  if (!win) return null;
  const share = async () => {
    const text = `${t('win.shareSaved', { n: win.n, total: win.total, where: ` ${t('win.at', { venue: win.venue })}` })}${t('win.shareTail')}`;
    const ok = await shareContent({ title: t('win.shareTitle'), text, url: shareUrl });
    onShare?.(ok);
    onClose();
  };
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center">
      <div className="absolute inset-0 bg-background/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md rounded-t-3xl surface-1 border-t hairline px-6 pt-6" style={{ paddingBottom: 'calc(1.5rem + env(safe-area-inset-bottom))' }}>
        <button onClick={onClose} aria-label={t('common.close')} className="absolute top-3 right-3 w-11 h-11 rounded-full surface-2 flex items-center justify-center text-muted-foreground"><X className="w-4 h-4" /></button>
        <div className="w-12 h-12 rounded-2xl bg-gradient-accent flex items-center justify-center glow-accent mb-4"><Check className="w-6 h-6 text-accent-foreground" /></div>
        <p className="text-[10px] font-mono-data uppercase tracking-[0.24em] text-accent mb-1.5">{t('win.eyebrow')}</p>
        <h2 className="font-display font-bold text-2xl text-foreground leading-tight">{t('win.saved', { n: win.n, total: win.total })}</h2>
        <p className="text-sm text-muted-foreground mt-1">{win.menu} · {t('win.at', { venue: win.venue })}</p>
        <button onClick={share} className="mt-6 w-full h-14 rounded-2xl bg-gradient-accent text-accent-foreground font-display font-bold text-sm flex items-center justify-center gap-2 glow-accent">
          <Share2 className="w-4 h-4" /> {t('win.share')}
        </button>
        <button onClick={onClose} className="mt-2 w-full h-12 text-sm text-muted-foreground">{t('win.later')}</button>
      </div>
    </div>
  );
}
