'use client';
import { X, Share2, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { shareContent } from '@/shared/lib/share';

export interface RedemptionWin {
  amount: number;          // ฿ saved (0 when the perk isn't a discount)
  valueDesc?: string;      // e.g. "Free dessert"
  poiName?: string;        // where it was redeemed
  totalSaved?: number;
}

/** After a redemption is confirmed, invite the guest to share it. Web version of the app's
 *  RedeemSuccess: same props and strings (`win.*`), a CSS sheet instead of framer-motion, no haptics. */
export default function RedeemSuccess({ win, onClose, shareUrl = 'https://routte.to', onShare }: {
  win: RedemptionWin | null;
  onClose: () => void;
  shareUrl?: string;
  onShare?: (info: { amount: number; shared: boolean }) => void;
}) {
  const { t } = useTranslation();
  if (!win) return null;
  const share = async () => {
    const where = win.poiName ? ` ${t('win.at', { venue: win.poiName })}` : '';
    const headline = win.amount > 0
      ? t('win.shareSaved', { amount: win.amount.toLocaleString(), where })
      : t('win.shareUnlocked', { perk: win.valueDesc || t('win.aPerk'), where });
    const ok = await shareContent({ title: t('win.shareTitle'), text: `${headline}${t('win.shareTail')}`, url: shareUrl });
    onShare?.({ amount: win.amount || 0, shared: ok });
    onClose();
  };
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center">
      <div className="absolute inset-0 bg-background/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md rounded-t-3xl surface-1 border-t hairline px-6 pt-6" style={{ paddingBottom: 'calc(1.5rem + env(safe-area-inset-bottom))' }}>
        <button onClick={onClose} aria-label={t('common.close')} className="absolute top-3 right-3 w-11 h-11 rounded-full surface-2 flex items-center justify-center text-muted-foreground"><X className="w-4 h-4" /></button>
        <div className="w-12 h-12 rounded-2xl bg-gradient-accent flex items-center justify-center glow-accent mb-4"><Sparkles className="w-6 h-6 text-accent-foreground" /></div>
        <p className="text-[10px] font-mono-data uppercase tracking-[0.24em] text-accent mb-1.5">{t('win.eyebrow')}</p>
        <h2 className="font-display font-bold text-2xl text-foreground leading-tight">
          {win.amount > 0 ? t('win.saved', { amount: win.amount.toLocaleString() }) : (win.valueDesc || t('win.applied'))}
        </h2>
        {win.poiName && <p className="text-sm text-muted-foreground mt-1">{t('win.at', { venue: win.poiName })}</p>}
        <button onClick={share} className="mt-6 w-full h-14 rounded-2xl bg-gradient-accent text-accent-foreground font-display font-bold text-sm flex items-center justify-center gap-2 glow-accent">
          <Share2 className="w-4 h-4" /> {t('win.share')}
        </button>
        <button onClick={onClose} className="mt-2 w-full h-12 text-sm text-muted-foreground">{t('win.later')}</button>
      </div>
    </div>
  );
}
