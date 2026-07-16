import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { haptic } from '@/lib/haptic';
import PayApprovalSheet from '@/components/PayApprovalSheet';

type PendingCharge = { id: string; amount: number; poiName?: string | null; cardLast4?: string | null };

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

    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || cancelled) return;
      const uid = user.id;

      const onPending = (row: any) => {
        if (!row || row.status !== 'pending' || row.member_id !== uid) return;
        haptic('medium');
        setPendingCharge({ id: row.id, amount: Number(row.amount) || 0, poiName: row.poi_name, cardLast4: null });
      };

      ch = supabase
        .channel(`paycharge:${uid}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'pos_charges', filter: `member_id=eq.${uid}` }, (p) => onPending(p.new))
        .subscribe();

      // Catch a charge that's already waiting (opened from the push, or the
      // realtime INSERT landed before we subscribed). Only surface a *fresh*
      // request (< 3 min) — an abandoned/timed-out charge must never re-pop.
      const freshCutoff = new Date(Date.now() - 3 * 60 * 1000).toISOString();
      const { data: pc } = await (supabase.from as any)('pos_charges')
        .select('id, amount, poi_name').eq('member_id', uid).eq('status', 'pending')
        .gt('created_at', freshCutoff)
        .order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (pc && !cancelled) {
        setPendingCharge({ id: pc.id, amount: Number(pc.amount) || 0, poiName: pc.poi_name, cardLast4: null });
      }
    })();

    return () => { cancelled = true; if (ch) supabase.removeChannel(ch); };
  }, []);

  return <PayApprovalSheet charge={pendingCharge} onDone={() => setPendingCharge(null)} />;
}
