import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { passApi, baht, type PayoutLine, type Partner } from '@/admin/passApi';
import { PageHead, MockBanner, downloadCsv } from '@/admin/PassBits';

const firstOfMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`; };

const AdminPassPayouts = () => {
  const [period, setPeriod] = useState(firstOfMonth());
  const [lines, setLines] = useState<PayoutLine[] | null>(null);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const load = useCallback(async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(period)) return;
    try {
      const [l, p] = await Promise.all([passApi.listPayoutLines(period), passApi.listPartners()]);
      setLines(l); setPartners(p); setError(null);
    } catch (e) { setError((e as Error).message); }
  }, [period]);
  useEffect(() => { setLines(null); load(); }, [load]);

  const nameOf = useMemo(() => new Map(partners.map((p) => [p.id, p.name])), [partners]);
  const sums = useMemo(() => {
    const s = { merchant: 0, partner: 0, wht: 0, paid: 0 };
    (lines || []).forEach((l) => { s[l.payee_kind] += l.amount_thb; s.wht += l.wht_thb; if (l.paid_at) s.paid += l.amount_thb; });
    return s;
  }, [lines]);

  const run = async () => {
    const had = (lines?.length || 0) > 0;
    if (!window.confirm(`${had ? 'Re-run' : 'Run'} payouts for the period starting ${period}?${had ? '\n\nThis rebuilds the unpaid lines for that period.' : ''}\n\nMerchants are paid on actual redemptions; partners get commission with 3% withholding.`)) return;
    setRunning(true);
    try { await passApi.runPayout(period); toast.success('Payout run complete'); await load(); } catch (e) { toast.error((e as Error).message); }
    setRunning(false);
  };

  const exportCsv = () => {
    if (!lines?.length) return;
    downloadCsv(`routte-payouts-${period}.csv`, [
      ['period', 'payee_kind', 'payee', 'order_id', 'stop_id', 'gross_thb', 'wht_thb', 'net_thb', 'paid_at'],
      ...lines.map((l) => [l.period, l.payee_kind, l.payee_kind === 'partner' ? nameOf.get(l.payee_id) || l.payee_id : l.payee_id, l.order_id, l.stop_id,
        l.amount_thb, l.wht_thb, Math.round((l.amount_thb - l.wht_thb) * 100) / 100, l.paid_at]),
    ]);
  };

  return (
    <div className="p-4 md:p-6 max-w-4xl space-y-4">
      <PageHead title="Pass payouts" hint="Merchants are paid bi-weekly on actual redemptions; hotels and creators monthly. Partner commission carries 3% withholding tax." />
      <MockBanner />
      <div className="flex flex-wrap items-center gap-2">
        <Input type="date" className="w-44" value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="Period start" />
        <Button size="sm" onClick={run} disabled={running}>{running ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Run period'}</Button>
        <Button size="sm" variant="outline" onClick={exportCsv} disabled={!lines?.length}>Export CSV</Button>
      </div>
      {error && <p className="text-sm text-destructive">Couldn't load: {error}</p>}
      {!lines && !error && <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />}
      {lines && (
        <>
          <div className="grid gap-2 sm:grid-cols-4 text-sm">
            <div className="rounded-lg border hairline surface-1 p-3"><div className="text-[11px] text-muted-foreground">Merchants</div><b>{baht(sums.merchant)}</b></div>
            <div className="rounded-lg border hairline surface-1 p-3"><div className="text-[11px] text-muted-foreground">Partners (gross)</div><b>{baht(sums.partner)}</b></div>
            <div className="rounded-lg border hairline surface-1 p-3"><div className="text-[11px] text-muted-foreground">WHT to remit</div><b>{baht(sums.wht)}</b></div>
            <div className="rounded-lg border hairline surface-1 p-3"><div className="text-[11px] text-muted-foreground">Already paid</div><b>{baht(sums.paid)}</b></div>
          </div>
          {lines.length === 0 ? <p className="text-sm text-muted-foreground">No lines for this period yet — run it.</p> : (
            <div className="overflow-x-auto rounded-xl border hairline">
              <table className="w-full text-xs">
                <thead className="text-muted-foreground text-left"><tr>
                  <th className="p-2">Payee</th><th className="p-2">Kind</th><th className="p-2">Order</th><th className="p-2 text-right">Gross</th><th className="p-2 text-right">WHT</th><th className="p-2 text-right">Net</th><th className="p-2">Paid</th>
                </tr></thead>
                <tbody>
                  {lines.map((l, i) => (
                    <tr key={i} className="border-t hairline">
                      <td className="p-2">{l.payee_kind === 'partner' ? nameOf.get(l.payee_id) || l.payee_id : l.payee_id}</td>
                      <td className="p-2">{l.payee_kind}</td>
                      <td className="p-2 font-mono-data">{l.order_id.slice(0, 8)}{l.stop_id ? ` · stop ${l.stop_id}` : ''}</td>
                      <td className="p-2 text-right">{baht(l.amount_thb)}</td>
                      <td className="p-2 text-right">{l.wht_thb ? baht(l.wht_thb) : '—'}</td>
                      <td className="p-2 text-right">{baht(l.amount_thb - l.wht_thb)}</td>
                      <td className="p-2">{l.paid_at ? new Date(l.paid_at).toLocaleDateString() : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default AdminPassPayouts;
