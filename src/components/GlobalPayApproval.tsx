import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { haptic } from '@/lib/haptic';
import PayApprovalSheet from '@/components/PayApprovalSheet';

type PendingCharge = { id: string; amount: number; poiName?: string | null; cardLast4?: string | null; billAmount?: number | null; discountAmount?: number | null };

// App-wide scan-to-pay approval. A merchant can request a charge while the member
// is on ANY screen (or has the app freshly foregrounded), so the approval sheet
// must be able to pop globally — not only on the Passport page. Without this the
// charge silently strands as 'pending' unless the member happens to be sitting on
// Passport at the moment of the scan, which is exactly why scan-to-pay "never
// charged". Rendered once, high in the tree, whenever there's a session.
export default function GlobalPayApproval() {
  const [pendingCharge, setPendingCharge] = useState<PendingCharge | null>(null);

  useEffect(() => {
    let ch: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;
    let removeAppListener: (() => void) | undefined;

    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || cancelled) return;
      const uid = user.id;

      const onPending = (row: any) => {
        if (!row || row.status !== 'pending' || row.member_id !== uid || row.stripe_payment_intent_id) return;
        haptic('medium');
        setPendingCharge({ id: row.id, amount: Number(row.amount) || 0, poiName: row.poi_name, cardLast4: null, billAmount: Number(row.bill_amount) || null, discountAmount: Number(row.discount_amount) || null });
      };

      ch = supabase
        .channel(`paycharge:${uid}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'pos_charges', filter: `member_id=eq.${uid}` }, (p) => onPending(p.new))
        .subscribe();

      // Catch a charge that's already waiting (opened from the push, or the
      // realtime INSERT landed before we subscribed). Only surface a *fresh*
      // request (< 3 min) — an abandoned/timed-out charge must never re-pop.
      const sweep = async () => {
        const freshCutoff = new Date(Date.now() - 3 * 60 * 1000).toISOString();
        const { data: pc, error } = await (supabase.from as any)('pos_charges')
          .select('id, amount, poi_name, bill_amount, discount_amount').eq('member_id', uid).eq('status', 'pending')
          // Already confirmed — the charge is running and only its status
          // update is outstanding. Asking again would invite a second tap.
          .is('stripe_payment_intent_id', null)
          .gt('created_at', freshCutoff)
          .order('created_at', { ascending: false }).limit(1).maybeSingle();
        if (error) { console.error('pending-charge sweep failed', error.message); return; }
        if (pc && !cancelled) {
          setPendingCharge({ id: pc.id, amount: Number(pc.amount) || 0, poiName: pc.poi_name, cardLast4: null, billAmount: Number(pc.bill_amount) || null, discountAmount: Number(pc.discount_amount) || null });
        }
      };

      await sweep();
      if (cancelled) return;

      // Re-sweep on foreground. This is the case that actually happens at a
      // counter: the member's phone is asleep or the app is backgrounded while
      // staff scan and enter the bill, so the realtime socket is down when the
      // INSERT lands and the mount-time sweep already ran minutes ago. Without
      // this, the member unlocks their phone to nothing at all and the charge
      // strands as 'pending' until it expires.
      try {
        const { App } = await import('@capacitor/app');
        const handle = await App.addListener('appStateChange', ({ isActive }) => { if (isActive) sweep(); });
        // Unmounted (signed out) while the listener was being added: the
        // cleanup has already run and would never remove this one.
        if (cancelled) void handle.remove();
        else removeAppListener = () => handle.remove();
      } catch { /* web build — the tab regaining focus keeps the socket alive */ }
    })();

    return () => { cancelled = true; if (ch) supabase.removeChannel(ch); removeAppListener?.(); };
  }, []);

  return <PayApprovalSheet charge={pendingCharge} onDone={() => setPendingCharge(null)} />;
}
