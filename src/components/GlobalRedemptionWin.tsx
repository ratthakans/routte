// The celebration that fires the moment a merchant confirms a perk.
//
// It lived inside Passport — subscription and sheet both — which was fine while
// the QR also lived inside Passport. It doesn't any more: since build 23 the
// code is one tap from every screen, and the likeliest place to be scanned is
// Home or the middle of a trip. On those screens the subscription was never
// running, so a member watched a merchant confirm their discount and saw
// nothing at all: no confetti, no amount, no share prompt — and the QR sheet
// stayed open, because the only thing that closed it was this handler.
//
// GlobalPayApproval already learned this for charges. Same treatment.
import { useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';
import RedemptionWinSheet, { type RedemptionWin } from '@/components/RedemptionWinSheet';
import { usePassportQR } from '@/components/PassportQRProvider';
import { estimateSaved, getStamps } from '@/lib/passport';
import { haptic } from '@/lib/haptic';
import { track } from '@/lib/analytics';

/** Passport listens for this to refresh its own counters. */
export const REDEMPTION_EVENT = 'routte:redemption-confirmed';

const GlobalRedemptionWin = () => {
  const { t } = useTranslation();
  const { closeQR } = usePassportQR();
  const [win, setWin] = useState<RedemptionWin | null>(null);
  const seen = useRef<Set<string>>(new Set());

  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let alive = true;

    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || !alive) return;

      const celebrate = async (row: Record<string, unknown>) => {
        if (!row || row.status !== 'confirmed') return;
        // INSERT and UPDATE can both fire for one redemption — count it once.
        const id = row.id as string | undefined;
        if (id) {
          if (seen.current.has(id)) return;
          seen.current.add(id);
        }
        // Savings, not the bill: mirror the reload path so the number doesn't
        // show the full amount and then shrink on the next refresh.
        const amount = estimateSaved(row.value_desc as string | null, Number(row.amount) || 0);

        closeQR();
        haptic('success');
        confetti({ particleCount: 80, spread: 65, origin: { y: 0.4 }, colors: ['#f97316', '#fdba74', '#ffffff'] });
        toast.success(
          amount > 0
            ? t('passport.youSaved', { amount: amount.toLocaleString() })
            : t('passport.perkApplied', { perk: (row.value_desc as string) || t('passport.perkFallback') }),
        );
        track('redemption_confirmed_realtime', { amount });

        // The running total is read back rather than accumulated locally: this
        // can now fire on a screen that never loaded the member's stamps.
        let totalSaved: number | undefined;
        try { totalSaved = (await getStamps(user.id)).savedTotal; } catch { /* the sheet works without it */ }

        window.dispatchEvent(new CustomEvent(REDEMPTION_EVENT, { detail: { amount, totalSaved } }));
        setWin({
          amount,
          valueDesc: (row.value_desc as string) || undefined,
          poiName: (row.poi_name as string) || undefined,
          totalSaved,
        });
      };

      channel = supabase
        .channel(`redemption-win:${user.id}`)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'redemptions', filter: `user_id=eq.${user.id}` }, (p) => void celebrate(p.new))
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'redemptions', filter: `user_id=eq.${user.id}` }, (p) => void celebrate(p.new))
        .subscribe();
    })();

    return () => {
      alive = false;
      if (channel) supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <RedemptionWinSheet win={win} onClose={() => setWin(null)} />;
};

export default GlobalRedemptionWin;
