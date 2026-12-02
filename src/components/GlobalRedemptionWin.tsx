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
import RedeemSuccess, { type RedemptionWin } from '@/shared/redeem/RedeemSuccess';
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
    let removeAppListener: (() => void) | undefined;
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
        if (!alive) return;

        window.dispatchEvent(new CustomEvent(REDEMPTION_EVENT, { detail: { amount, totalSaved } }));
        setWin({
          amount,
          valueDesc: (row.value_desc as string) || undefined,
          poiName: (row.poi_name as string) || undefined,
          totalSaved,
        });
      };

      // Catch a confirmation that landed while the socket was down. This is
      // the case that actually happens at a counter: the member's phone is
      // asleep or the app is backgrounded while staff scan and enter the bill,
      // so realtime is not connected when the row flips to confirmed.
      // GlobalPayApproval learned exactly this for charges; a perk that goes
      // uncelebrated is quieter but just as wrong — nothing on the member's
      // screen ever says the discount worked.
      const sweep = async () => {
        const fresh = new Date(Date.now() - 3 * 60 * 1000).toISOString();
        const { data, error } = await supabase
          .from('redemptions')
          .select('id, value_desc, amount, status, confirmed_at')
          .eq('user_id', user.id)
          .eq('status', 'confirmed')
          .gt('confirmed_at', fresh)
          .order('confirmed_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (error || !data || !alive) return;
        void celebrate(data as Record<string, unknown>);
      };

      // Subscribe first, sweep second. The other way round, a confirmation
      // landing between the sweep's read and the subscribe was in neither —
      // and `seen` already makes one arriving through both count once.
      channel = supabase
        .channel(`redemption-win:${user.id}`)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'redemptions', filter: `user_id=eq.${user.id}` }, (p) => void celebrate(p.new))
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'redemptions', filter: `user_id=eq.${user.id}` }, (p) => void celebrate(p.new))
        .subscribe();

      try {
        const { App } = await import('@capacitor/app');
        const handle = await App.addListener('appStateChange', ({ isActive }) => { if (isActive) void sweep(); });
        // Unmounted while the listener was being added: the cleanup already
        // ran, so this one would never be removed.
        if (!alive) void handle.remove();
        else removeAppListener = () => handle.remove();
      } catch { /* web build — a focused tab keeps its socket */ }

      if (alive) await sweep();
    })();

    return () => {
      alive = false;
      if (channel) supabase.removeChannel(channel);
      removeAppListener?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <RedeemSuccess
      win={win}
      onClose={() => setWin(null)}
      onShare={({ amount, shared }) => track('redemption_shared', { amount, shared })}
    />
  );
};

export default GlobalRedemptionWin;
