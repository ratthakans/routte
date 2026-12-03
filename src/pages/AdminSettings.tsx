import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Switch } from '@/components/ui/switch';
import { passApi, type PassSettings, type TaxMode } from '@/admin/passApi';
import { MockBanner, selectCls, InlineError, AuditTrail } from '@/admin/PassBits';
import { LoadingState, ErrorState } from '@/admin/ui';
import { useConfirm } from '@/admin/useConfirm';

const TAX_LABEL: Record<TaxMode, string> = { individual: 'Individual (บุคคลธรรมดา)', company: 'Company' };
// What the web app needs before it shows a seller or opens checkout. These live in the web app's code
// (apps/web/src/web/operator.ts), not in the database, so this screen cannot tell which are filled.
const OPERATOR_FIELDS: Record<TaxMode, string[]> = {
  individual: ['Display name', 'Commercial registration number', 'Address'],
  company: ['Legal name', 'Tax ID', 'Address'],
};

const AdminSettings = () => {
  const confirm = useConfirm();
  const [s, setS] = useState<PassSettings | null>(null);
  const [liveRoutes, setLiveRoutes] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [auditKey, setAuditKey] = useState(0);

  const load = useCallback(async () => {
    try { setS(await passApi.getSettings()); setError(null); } catch (e) { setError((e as Error).message); }
    passApi.listRoutes().then((r) => setLiveRoutes(r.filter((x) => x.status === 'live').length), () => setLiveRoutes(null));
  }, []);
  useEffect(() => { load(); }, [load]);

  const run = async (fn: () => Promise<void>, ok: string) => {
    setActionError(null);
    try { await fn(); toast.success(ok); setAuditKey((k) => k + 1); await load(); }
    catch (e) { setActionError((e as Error).message); }
  };

  const setSales = async (open: boolean) => {
    if (!s) return;
    const yes = await confirm(open ? {
      title: 'Open pass sales?',
      description: 'Anyone can buy a live route and pay real money. Check first that the operator details are filled in on the web app, the refund terms are published and Stripe is on the right keys.',
      details: [{ label: 'Live routes', value: liveRoutes === null ? 'unknown' : String(liveRoutes) }, { label: 'Seller', value: TAX_LABEL[s.seller_tax_mode] }],
      confirmLabel: 'Open sales', typeToConfirm: 'SELL', destructive: true,
    } : {
      title: 'Close pass sales?', description: 'No new pass can be bought. Passes already sold keep working.', confirmLabel: 'Close sales',
    });
    if (yes) await run(() => passApi.setSalesOpen(open), open ? 'Sales are open' : 'Sales are closed');
  };

  const setTax = async (mode: TaxMode) => {
    if (!s || mode === s.seller_tax_mode) return;
    if (!(await confirm({
      title: mode === 'company' ? 'Switch the seller to a company?' : 'Switch the seller to an individual?',
      description: mode === 'company'
        ? 'Partners flagged as companies get 3% withholding on commission lines from the next payout build. Confirm the treatment with the accountant first.'
        : 'No withholding tax is deducted from partners on new payout builds. Runs already built keep their lines.',
      details: [{ label: 'Now', value: TAX_LABEL[s.seller_tax_mode] }, { label: 'Becomes', value: TAX_LABEL[mode] }],
      confirmLabel: 'Change seller tax mode', destructive: true,
    }))) return;
    await run(() => passApi.setTaxMode(mode), 'Seller tax mode saved');
  };

  return (
    <div className="space-y-4 max-w-3xl">
      <MockBanner />
      {error && <ErrorState message={error} onRetry={load} />}
      {!s && !error && <LoadingState />}
      <InlineError message={actionError} />
      {s && (
        <>
          <section className="rounded-xl border hairline surface-1 p-4 space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold">Pass sales</h2>
                <p className="text-xs text-muted-foreground">Checked on the server: while closed, checkout refuses every purchase, whatever the website shows.</p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className={`text-sm font-semibold ${s.sales_open ? 'text-emerald-600' : ''}`}>{s.sales_open === null ? 'Unavailable' : s.sales_open ? 'Open' : 'Closed'}</span>
                <Switch checked={!!s.sales_open} disabled={s.sales_open === null} onCheckedChange={setSales} aria-label="Pass sales open" />
              </div>
            </div>
            {s.sales_open === null && <p className="text-xs text-amber-600">The sales-gate migration (20261207090000) is not applied yet.</p>}
            {liveRoutes === 0 && <p className="text-xs text-muted-foreground">No route is live, so there is nothing to buy even when open.</p>}
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs space-y-1">
              <p><b>Operator details are not checked here.</b> They are written in the web app's code (<code>apps/web/src/web/operator.ts</code>), not in the database. Before opening sales, confirm these are filled in for a {s.seller_tax_mode === 'company' ? 'company' : 'sole proprietor'}:</p>
              <ul className="list-disc pl-5">{OPERATOR_FIELDS[s.seller_tax_mode].map((f) => <li key={f}>{f}</li>)}</ul>
            </div>
            <AuditTrail kind="pass_settings" id="sales_open" refreshKey={auditKey} />
          </section>

          <section className="rounded-xl border hairline surface-1 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold">Seller tax mode</h2>
                <p className="text-xs text-muted-foreground max-w-xl">
                  {s.seller_tax_mode === 'company' ? 'Company: partners flagged as companies get 3% withholding on their commission. VAT lines are not generated yet.'
                    : 'Individual seller (บุคคลธรรมดา): no withholding is deducted from partners and there are no VAT lines.'}
                </p>
              </div>
              <select className={`${selectCls} !w-56`} value={s.seller_tax_mode} onChange={(e) => setTax(e.target.value as TaxMode)} aria-label="Seller tax mode">
                <option value="individual">{TAX_LABEL.individual}</option><option value="company">{TAX_LABEL.company}</option>
              </select>
            </div>
            <AuditTrail kind="pass_settings" id="seller_tax_mode" refreshKey={auditKey} />
          </section>
        </>
      )}
    </div>
  );
};

export default AdminSettings;
