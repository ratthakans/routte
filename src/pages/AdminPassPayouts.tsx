import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { passApi, thb, type PayoutLine, type PayoutRun, type Partner, type PayoutAccount, type PayeeKind, type RunStatus } from '@/admin/passApi';
import { MockBanner, downloadCsv, selectCls, InlineError, AuditTrail } from '@/admin/PassBits';
import { LoadingState, ErrorState, EmptyState } from '@/admin/ui';
import { useConfirm } from '@/admin/useConfirm';

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// Merchants are paid bi-weekly (1–15, 16–end); partners monthly.
const periods = (kind: PayeeKind): { label: string; start: string; end: string }[] => {
  const out: { label: string; start: string; end: string }[] = [];
  const now = new Date();
  for (let m = 0; m < 3; m++) {
    const first = new Date(now.getFullYear(), now.getMonth() - m, 1);
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
    const name = first.toLocaleString('en', { month: 'short', year: 'numeric' });
    if (kind === 'partner') out.push({ label: `${name} (whole month)`, start: iso(first), end: iso(last) });
    else {
      out.push({ label: `${name} 16–${last.getDate()}`, start: iso(new Date(first.getFullYear(), first.getMonth(), 16)), end: iso(last) });
      out.push({ label: `${name} 1–15`, start: iso(first), end: iso(new Date(first.getFullYear(), first.getMonth(), 15)) });
    }
  }
  return out;
};
const STATUS_CLS: Record<RunStatus, string> = { draft: 'bg-secondary text-muted-foreground', locked: 'bg-amber-500/15 text-amber-600', paid: 'bg-emerald-500/15 text-emerald-600' };

const PaidDialog = ({ run, net, onClose, onDone }: { run: PayoutRun; net: number; onClose: () => void; onDone: () => void }) => {
  const [ref, setRef] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async () => {
    setBusy(true); setError(null);
    try { await passApi.setRunStatus(run, 'paid', ref.trim()); toast.success('Run marked as paid'); onDone(); }
    catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  return (
    <Dialog open onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Mark this run as paid</DialogTitle>
          <DialogDescription>Only after the transfers have gone out. Paid runs can no longer change.</DialogDescription>
        </DialogHeader>
        <dl className="rounded-lg border hairline divide-y hairline text-sm">
          {[['Payees', run.payee_kind === 'merchant' ? 'Merchants' : 'Partners'], ['Period', `${run.period_start} → ${run.period_end}`], ['Net to pay', thb(net)]].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 px-3 py-2"><dt className="text-muted-foreground">{k}</dt><dd className="font-medium">{v}</dd></div>
          ))}
        </dl>
        <label className="block space-y-1"><span className="text-xs text-muted-foreground">Payment reference (bank batch or transfer id)</span>
          <Input value={ref} onChange={(e) => setRef(e.target.value)} className="text-base" /></label>
        <InlineError message={error} />
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button disabled={busy || !ref.trim()} onClick={go}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Mark paid'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const AdminPassPayouts = () => {
  const confirm = useConfirm();
  const [kind, setKind] = useState<PayeeKind>('merchant');
  const [pIdx, setPIdx] = useState(0);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [runs, setRuns] = useState<PayoutRun[] | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [lines, setLines] = useState<PayoutLine[] | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [partners, setPartners] = useState<Partner[]>([]);
  const [accounts, setAccounts] = useState<PayoutAccount[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [paying, setPaying] = useState(false);
  const [auditKey, setAuditKey] = useState(0);

  const options = useMemo(() => periods(kind), [kind]);
  useEffect(() => { const o = options[0]; setPIdx(0); setStart(o.start); setEnd(o.end); }, [options]);

  const loadRuns = useCallback(async () => {
    try {
      const [r, p, a] = await Promise.all([passApi.listRuns(), passApi.listPartners(), passApi.listPayoutAccounts()]);
      setRuns(r); setPartners(p); setAccounts(a); setError(null);
    } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { loadRuns(); }, [loadRuns]);

  const run = runs?.find((r) => r.id === sel) || null;
  const loadLines = useCallback(async (id: string) => {
    setLines(null);
    try {
      const l = await passApi.listLines(id); setLines(l);
      setNames(await passApi.poiNames([...new Set(l.filter((x) => x.payee_kind === 'merchant').map((x) => x.payee_id))]));
    } catch (e) { setActionError((e as Error).message); setLines([]); }
  }, []);
  useEffect(() => { if (sel) loadLines(sel); }, [sel, loadLines]);

  const nameOf = (l: PayoutLine) => (l.payee_kind === 'partner' ? partners.find((p) => p.id === l.payee_id)?.name : names[l.payee_id]) || l.payee_id.slice(0, 8);
  const sums = useMemo(() => {
    const s = { gross: 0, wht: 0, vat: 0 };
    (lines || []).forEach((l) => { s.gross += l.amount_satang; s.wht += l.wht_satang; s.vat += l.vat_satang; });
    return { ...s, net: s.gross - s.wht };
  }, [lines]);

  const build = async () => {
    setActionError(null);
    if (!(await confirm({
      title: `Build the ${kind === 'merchant' ? 'merchant' : 'partner'} payout run?`,
      description: 'Adds lines for redemptions or paid orders in this period that are not in the run yet. A run that is locked or paid cannot change.',
      details: [{ label: 'Period', value: `${start} → ${end}` }, { label: 'Effect', value: 'Creates or tops up a draft run' }], confirmLabel: 'Build run',
    }))) return;
    setBusy(true);
    try { const r = await passApi.buildRun(kind, start, end); toast.success(`Run built: ${r.lines} lines, ${thb(r.gross_satang)} gross`); await loadRuns(); setSel(r.run_id); setAuditKey((k) => k + 1); if (r.run_id === sel) loadLines(r.run_id); }
    catch (e) { setActionError((e as Error).message); }
    setBusy(false);
  };
  const setStatus = async (r: PayoutRun, status: RunStatus) => {
    setActionError(null);
    const ok = await confirm({
      title: status === 'locked' ? 'Lock this run?' : 'Reopen this run as a draft?',
      description: status === 'locked' ? 'No more lines can be added. You can still reopen it until it is marked paid.' : 'Lines can change again until it is locked.',
      details: [{ label: 'Period', value: `${r.period_start} → ${r.period_end}` }, { label: 'Net', value: thb(sums.net) }],
      confirmLabel: status === 'locked' ? 'Lock run' : 'Reopen as draft',
    });
    if (!ok) return;
    setBusy(true);
    try { await passApi.setRunStatus(r, status); toast.success(`Run ${status}`); await loadRuns(); setAuditKey((k) => k + 1); }
    catch (e) { setActionError((e as Error).message); }
    setBusy(false);
  };

  const exportCsv = () => {
    if (!run || !lines?.length) return;
    downloadCsv(`routte-payouts-${run.payee_kind}-${run.period_start}_${run.period_end}.csv`, [
      ['period_start', 'period_end', 'payee_kind', 'payee', 'tax_id', 'order_id', 'stop_id', 'gross_thb', 'wht_thb', 'vat_thb', 'net_thb', 'run_status', 'paid_ref'],
      ...lines.map((l) => {
        const tax = l.payee_kind === 'partner' ? accounts.find((a) => a.partner_id === l.payee_id)?.tax_id ?? '' : '';
        return [run.period_start, run.period_end, l.payee_kind, nameOf(l), tax, l.order_id, l.stop_id, l.amount_satang / 100, l.wht_satang / 100, l.vat_satang / 100, (l.amount_satang - l.wht_satang) / 100, run.status, run.paid_ref];
      }),
    ]);
  };

  return (
    <div className="space-y-5">
      <MockBanner />
      <section className="rounded-xl border hairline surface-1 p-4 space-y-3">
        <h2 className="text-sm font-semibold">New run</h2>
        <div className="flex flex-wrap items-end gap-2">
          <label className="space-y-1"><span className="text-[11px] text-muted-foreground block">Payees</span>
            <select className={`${selectCls} !w-36`} value={kind} onChange={(e) => setKind(e.target.value as PayeeKind)}>
              <option value="merchant">Merchants</option><option value="partner">Partners</option>
            </select></label>
          <label className="space-y-1"><span className="text-[11px] text-muted-foreground block">Period</span>
            <select className={`${selectCls} !w-52`} value={pIdx} onChange={(e) => { const i = Number(e.target.value); setPIdx(i); setStart(options[i].start); setEnd(options[i].end); }}>
              {options.map((o, i) => <option key={o.label} value={i}>{o.label}</option>)}
            </select></label>
          <label className="space-y-1"><span className="text-[11px] text-muted-foreground block">From</span><Input type="date" className="w-40" value={start} onChange={(e) => setStart(e.target.value)} /></label>
          <label className="space-y-1"><span className="text-[11px] text-muted-foreground block">To</span><Input type="date" className="w-40" value={end} onChange={(e) => setEnd(e.target.value)} /></label>
          <Button size="sm" onClick={build} disabled={busy || !start || !end}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Build run'}</Button>
        </div>
        <p className="text-xs text-muted-foreground">Dates are Bangkok days. Building again adds only what is missing.</p>
      </section>

      {error && <ErrorState message={error} onRetry={loadRuns} />}
      {!runs && !error && <LoadingState />}
      {runs?.length === 0 && <EmptyState title="No payout runs yet." hint="Build the first one above." />}
      {runs && runs.length > 0 && (
        <div className="overflow-x-auto rounded-xl border hairline">
          <table className="w-full text-xs">
            <thead className="text-muted-foreground text-left"><tr><th className="p-2">Payees</th><th className="p-2">Period</th><th className="p-2">Status</th><th className="p-2">Paid</th></tr></thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id} onClick={() => { setSel(r.id); setActionError(null); }} className={`border-t hairline cursor-pointer hover:bg-secondary/40 ${sel === r.id ? 'bg-secondary/60' : ''}`}>
                  <td className="p-2 capitalize">{r.payee_kind}s</td>
                  <td className="p-2">{r.period_start} → {r.period_end}</td>
                  <td className="p-2"><span className={`px-2 py-0.5 rounded-full text-[11px] ${STATUS_CLS[r.status]}`}>{r.status}</span></td>
                  <td className="p-2">{r.paid_at ? `${new Date(r.paid_at).toLocaleDateString()} · ${r.paid_ref}` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {run && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold capitalize">{run.payee_kind} run · {run.period_start} → {run.period_end}
              <span className={`ml-2 px-2 py-0.5 rounded-full text-[11px] ${STATUS_CLS[run.status]}`}>{run.status}</span></h2>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={exportCsv} disabled={!lines?.length}>Export CSV</Button>
              {run.status === 'draft' && <Button size="sm" disabled={busy || !lines?.length} onClick={() => setStatus(run, 'locked')}>Lock run</Button>}
              {run.status === 'locked' && <Button size="sm" variant="outline" disabled={busy} onClick={() => setStatus(run, 'draft')}>Reopen as draft</Button>}
              {run.status === 'locked' && <Button size="sm" disabled={busy} onClick={() => setPaying(true)}>Mark paid…</Button>}
            </div>
          </div>
          <InlineError message={actionError} />
          {!lines && <LoadingState />}
          {lines && (
            <>
              <div className="grid gap-2 sm:grid-cols-4 text-sm">
                {[['Lines', String(lines.length)], ['Gross', thb(sums.gross)], ['WHT 3% to remit', thb(sums.wht)], ['Net to pay', thb(sums.net)]].map(([k, v]) => (
                  <div key={k} className="rounded-lg border hairline surface-1 p-3"><div className="text-[11px] text-muted-foreground">{k}</div><b>{v}</b></div>
                ))}
              </div>
              {lines.length === 0 ? <EmptyState title="This run has no lines." hint="Nothing was redeemed or sold in the period." /> : (
                <div className="overflow-x-auto rounded-xl border hairline">
                  <table className="w-full text-xs">
                    <thead className="text-muted-foreground text-left"><tr>
                      <th className="p-2">Payee</th><th className="p-2">Order</th><th className="p-2 text-right">Gross</th><th className="p-2 text-right">WHT</th><th className="p-2 text-right">Net</th>
                    </tr></thead>
                    <tbody>
                      {lines.map((l) => (
                        <tr key={l.id} className="border-t hairline">
                          <td className="p-2">{nameOf(l)}</td>
                          <td className="p-2 font-mono-data">{l.order_id.slice(0, 8)}{l.stop_id ? ' · stop' : ''}</td>
                          <td className="p-2 text-right">{thb(l.amount_satang)}</td>
                          <td className="p-2 text-right">{l.wht_satang ? thb(l.wht_satang) : '—'}</td>
                          <td className="p-2 text-right">{thb(l.amount_satang - l.wht_satang)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
          <AuditTrail kind="payout_run" id={run.id} refreshKey={auditKey} />
        </section>
      )}
      {paying && run && <PaidDialog run={run} net={sums.net} onClose={() => setPaying(false)} onDone={() => { setPaying(false); loadRuns(); setAuditKey((k) => k + 1); }} />}
    </div>
  );
};

export default AdminPassPayouts;
