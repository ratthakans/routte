import { useEffect, useState } from 'react';
import { Banknote, RefreshCw, Play, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';

interface PendingRow {
  poi_id: string; venue: string; city: string | null;
  charge_count: number; gross_amount: number; commission_amount: number; net_amount: number;
  payouts_enabled: boolean;
}
interface PayoutRow {
  id: string; poi_id: string; gross_amount: number; commission_amount: number; net_amount: number;
  status: string; failure_reason: string | null; created_at: string; pois?: { name: string } | null;
}

const fmt = (n: number) => `฿${Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

/** Scan-to-pay money desk: what Routte owes each venue right now, and the
 *  history of nightly settlements. "Run payouts" triggers the same function
 *  the nightly cron calls — admin JWT authorized. */
const AdminPayouts = () => {
  const [pending, setPending] = useState<PendingRow[]>([]);
  const [history, setHistory] = useState<PayoutRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);

  const load = async () => {
    setLoading(true);
    const [{ data: p }, { data: h }] = await Promise.all([
      (supabase.rpc as any)('admin_pending_payouts'),
      (supabase.from as any)('merchant_payouts')
        .select('id, poi_id, gross_amount, commission_amount, net_amount, status, failure_reason, created_at, pois(name)')
        .order('created_at', { ascending: false }).limit(50),
    ]);
    setPending(((p as PendingRow[]) || []));
    setHistory(((h as PayoutRow[]) || []));
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const runPayouts = async () => {
    if (!window.confirm('Transfer all pending balances to onboarded venues now?')) return;
    setRunning(true);
    const { data, error } = await supabase.functions.invoke('payout-merchants', { body: {} });
    setRunning(false);
    if (error) { toast.error(error.message); return; }
    const paid = (data?.payouts || []).filter((r: any) => r.paid).length;
    const skipped = (data?.payouts || []).filter((r: any) => r.skipped).length;
    toast.success(`Payout run done — ${paid} paid, ${skipped} accumulating (not onboarded).`);
    load();
  };

  const totalPending = pending.reduce((s, r) => s + Number(r.net_amount), 0);
  const totalCommission = pending.reduce((s, r) => s + Number(r.commission_amount), 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-display font-bold text-foreground flex items-center gap-2">
            <Banknote className="w-5 h-5 text-accent" /> Payouts
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Scan-to-pay settlements — nightly cron, or run on demand.
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} className="h-9 px-3 rounded-lg border border-border text-foreground text-xs font-medium inline-flex items-center gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <button onClick={runPayouts} disabled={running || pending.length === 0}
            className="h-9 px-3 rounded-lg bg-gradient-accent text-accent-foreground text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50">
            {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />} Run payouts now
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <div className="rounded-xl border border-border surface-2 p-4">
          <p className="text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground">Owed to venues</p>
          <p className="text-2xl font-display font-bold text-foreground mt-1 tabular-nums">{fmt(totalPending)}</p>
        </div>
        <div className="rounded-xl border border-border surface-2 p-4">
          <p className="text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground">Routte commission (pending)</p>
          <p className="text-2xl font-display font-bold text-foreground mt-1 tabular-nums">{fmt(totalCommission)}</p>
        </div>
        <div className="rounded-xl border border-border surface-2 p-4">
          <p className="text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground">Venues with balance</p>
          <p className="text-2xl font-display font-bold text-foreground mt-1 tabular-nums">{pending.length}</p>
        </div>
      </div>

      <section>
        <h2 className="text-[11px] font-mono-data font-bold uppercase tracking-wider text-muted-foreground mb-2">Pending balances</h2>
        {loading ? (
          <div className="h-24 rounded-xl bg-secondary/40 animate-pulse" />
        ) : pending.length === 0 ? (
          <p className="text-sm text-muted-foreground p-4 rounded-xl border border-dashed border-border">Nothing owed — all settled.</p>
        ) : (
          <div className="rounded-xl border border-border overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-secondary/40 text-[11px] uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="text-left px-3 py-2">Venue</th>
                  <th className="text-right px-3 py-2">Charges</th>
                  <th className="text-right px-3 py-2">Gross</th>
                  <th className="text-right px-3 py-2">Commission</th>
                  <th className="text-right px-3 py-2">Net owed</th>
                  <th className="text-right px-3 py-2">Stripe</th>
                </tr>
              </thead>
              <tbody>
                {pending.map((r) => (
                  <tr key={r.poi_id} className="border-t border-border/60">
                    <td className="px-3 py-2.5 text-foreground">{r.venue}{r.city ? <span className="text-muted-foreground"> · {r.city}</span> : null}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{r.charge_count}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{fmt(r.gross_amount)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-accent">{fmt(r.commission_amount)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums font-bold text-foreground">{fmt(r.net_amount)}</td>
                    <td className="px-3 py-2.5 text-right">
                      {r.payouts_enabled
                        ? <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 text-[10px] font-bold">READY</span>
                        : <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500 text-[10px] font-bold">ONBOARDING</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2 className="text-[11px] font-mono-data font-bold uppercase tracking-wider text-muted-foreground mb-2">Settlement history</h2>
        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground p-4 rounded-xl border border-dashed border-border">No payouts yet.</p>
        ) : (
          <div className="space-y-1.5">
            {history.map((h) => (
              <div key={h.id} className="rounded-xl border border-border surface-2 px-4 py-2.5 flex items-center gap-3 text-sm">
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                  h.status === 'paid' ? 'bg-emerald-500/15 text-emerald-500'
                    : h.status === 'failed' ? 'bg-red-500/15 text-red-500' : 'bg-secondary text-muted-foreground'
                }`}>{h.status.toUpperCase()}</span>
                <span className="flex-1 min-w-0 truncate text-foreground">{(h as any).pois?.name || h.poi_id.slice(0, 8)}</span>
                {h.failure_reason && <span className="text-[11px] text-red-400 truncate max-w-[180px]">{h.failure_reason}</span>}
                <span className="tabular-nums text-muted-foreground">{new Date(h.created_at).toLocaleDateString()}</span>
                <span className="tabular-nums font-bold text-foreground">{fmt(h.net_amount)}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export default AdminPayouts;
