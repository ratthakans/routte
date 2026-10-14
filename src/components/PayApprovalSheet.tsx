import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { CreditCard, X, Loader2 } from 'lucide-react';
import { respondToCharge } from '@/lib/billing';
import { haptic } from '@/lib/haptic';
import { track } from '@/lib/analytics';
import { toast } from 'sonner';

export interface PendingCharge {
  id: string;
  /** What the card is actually charged, i.e. the bill less the member discount. */
  amount: number;
  poiName?: string | null;
  cardLast4?: string | null;
  /** Pre-discount bill, shown struck through beside the amount. */
  billAmount?: number | null;
  discountAmount?: number | null;
}

/** The moment of consent: a merchant asked to charge the member's card. Money
 *  only moves if they tap Confirm here. Blocks the screen so it can't be
 *  missed, and can't be charged silently. */
export default function PayApprovalSheet({ charge, onDone }: { charge: PendingCharge | null; onDone: () => void }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState<'confirm' | 'decline' | null>(null);

  const act = async (decline: boolean) => {
    if (!charge) return;
    setBusy(decline ? 'decline' : 'confirm');
    haptic(decline ? 'light' : 'medium');
    const res = await respondToCharge(charge.id, decline);
    setBusy(null);
    track('pos_charge_response', { amount: charge.amount, declined: decline, ok: !!res.ok });
    if (res.ok) {
      if (!decline) { haptic('success'); toast.success(t('pay.paid', { amount: charge.amount.toLocaleString() })); }
      onDone();
      return;
    }
    // A processing payment (202) will confirm asynchronously — close the sheet
    // with a neutral note rather than an error, and don't leave it re-tappable.
    if ((res as { processing?: boolean }).processing) {
      toast.info(res.message || t('pay.processing'));
      onDone();
      return;
    }
    // The charge is over: declined by the bank, already handled (another tap,
    // another device) or expired. Pay can't succeed now, so close and say why
    // — the venue scans again for a new attempt.
    const terminal: Record<string, string> = {
      charge_failed: 'pay.declined',
      not_pending: 'pay.alreadyHandled',
      expired: 'pay.expired',
      not_found: 'pay.alreadyHandled',
    };
    if (res.error && terminal[res.error]) {
      toast.error(t(terminal[res.error]));
      onDone();
      return;
    }
    // A genuine confirm failure: keep the sheet open so Pay can be retried
    // (dismissing would strand a still-pending charge with no way back to it).
    toast.error(res.message || t('pay.couldNotComplete'));
    if (decline) onDone();
  };

  return (
    <AnimatePresence>
      {charge && (
        <motion.div className="fixed inset-0 z-[70] flex items-end justify-center"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-background/80 backdrop-blur-sm" />
          <motion.div
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 320 }}
            className="relative w-full max-w-md rounded-t-3xl surface-1 border-t hairline px-6 pt-6"
            style={{ paddingBottom: 'calc(1.5rem + env(safe-area-inset-bottom))' }}
          >
            <div className="w-12 h-12 rounded-2xl bg-gradient-accent text-accent-foreground flex items-center justify-center glow-accent mb-4">
              <CreditCard className="w-6 h-6" />
            </div>
            <p className="text-[10px] font-mono-data uppercase tracking-[0.24em] text-accent mb-1.5">{t('pay.eyebrow')}</p>
            <div className="flex items-baseline gap-2.5 flex-wrap">
              <h2 className="font-display font-bold text-3xl text-foreground leading-tight tabular-nums">฿{charge.amount.toLocaleString()}</h2>
              {/* The saving is the whole reason to scan, so it sits next to the
                  figure rather than buried in the body copy. */}
              {!!charge.discountAmount && charge.discountAmount > 0 && (
                <span className="text-sm text-muted-foreground line-through tabular-nums">
                  ฿{(charge.billAmount ?? 0).toLocaleString()}
                </span>
              )}
            </div>
            {!!charge.discountAmount && charge.discountAmount > 0 && (
              <p className="text-[13px] font-semibold text-accent mt-1">
                {t('pay.youSaved', { amount: charge.discountAmount.toLocaleString() })}
              </p>
            )}
            <p className="text-sm text-muted-foreground mt-1">
              {t('pay.desc', {
                who: charge.poiName || t('pay.partnerVenue'),
                card: charge.cardLast4 ? t('pay.card', { last4: charge.cardLast4 }) : t('pay.savedCard'),
              })}
            </p>

            <button
              onClick={() => act(false)} disabled={!!busy}
              className="mt-6 w-full h-14 rounded-2xl bg-gradient-accent text-accent-foreground font-display font-bold text-sm flex items-center justify-center gap-2 uppercase tracking-wider glow-accent disabled:opacity-60"
            >
              {busy === 'confirm' ? <Loader2 className="w-4 h-4 animate-spin" /> : t('pay.pay', { amount: charge.amount.toLocaleString() })}
            </button>
            <button onClick={() => act(true)} disabled={!!busy}
              className="mt-2 w-full h-11 text-sm text-muted-foreground flex items-center justify-center gap-1.5 disabled:opacity-60">
              {busy === 'decline' ? <Loader2 className="w-4 h-4 animate-spin" /> : <><X className="w-4 h-4" /> {t('pay.notNow')}</>}
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
