import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { passApi, thb, type BreakageRow, type PartnerSalesRow, type LateRedemption } from '@/admin/passApi';
import { MockBanner, downloadCsv } from '@/admin/PassBits';
import { PageActions, LoadingState, ErrorState, EmptyState } from '@/admin/ui';

type Tab = 'breakage' | 'partners' | 'late';
const TABS: { id: Tab; label: string }[] = [{ id: 'breakage', label: 'Breakage' }, { id: 'partners', label: 'Partner sales' }, { id: 'late', label: 'Late redemptions' }];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const defaultFrom = () => { const d = new Date(); return iso(new Date(d.getFullYear(), d.getMonth() - 5, 1)); };

const Th = ({ children, right }: { children: React.ReactNode; right?: boolean }) => <th className={`p-2 ${right ? 'text-right' : ''}`}>{children}</th>;
const Td = ({ children, right, strong }: { children: React.ReactNode; right?: boolean; strong?: boolean }) => <td className={`p-2 ${right ? 'text-right' : ''} ${strong ? 'font-semibold' : ''}`}>{children}</td>;
const Table = ({ head, children }: { head: React.ReactNode; children: React.ReactNode }) => (
  <div className="overflow-x-auto rounded-xl border hairline"><table className="w-full text-xs"><thead className="text-muted-foreground text-left"><tr>{head}</tr></thead><tbody>{children}</tbody></table></div>
);

const AdminPassReports = () => {
  const [tab, setTab] = useState<Tab>('breakage');
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(() => iso(new Date()));
  const [breakage, setBreakage] = useState<BreakageRow[] | null>(null);
  const [partners, setPartners] = useState<PartnerSalesRow[] | null>(null);
  const [late, setLate] = useState<LateRedemption[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (tab !== 'late' && (!from || !to || to < from)) return;
    setError(null);
    try {
      if (tab === 'breakage') { setBreakage(null); setBreakage(await passApi.breakageReport(from, to)); }
      else if (tab === 'partners') { setPartners(null); setPartners(await passApi.partnerSalesReport(from, to)); }
      else { setLate(null); setLate(await passApi.lateRedemptions()); }
    } catch (e) { setError((e as Error).message); }
  }, [tab, from, to]);
  useEffect(() => { load(); }, [load]);

  const exportCsv = () => {
    if (tab === 'breakage' && breakage?.length) downloadCsv(`routte-breakage-${from}_${to}.csv`, [
      ['month', 'route', 'passes_expired', 'stops_paid', 'stops_unredeemed', 'breakage_pct', 'unredeemed_budget_thb'],
      ...breakage.map((r) => [r.month.slice(0, 7), r.route_title, r.passes, r.stops_paid, r.stops_unredeemed, r.stops_paid ? Math.round((r.stops_unredeemed / r.stops_paid) * 1000) / 10 : 0, r.unredeemed_satang / 100])]);
    if (tab === 'partners' && partners?.length) downloadCsv(`routte-partner-sales-${from}_${to}.csv`, [
      ['partner', 'kind', 'orders', 'gross_thb', 'refunded_thb', 'commission_thb', 'clawbacks_thb', 'paid_thb', 'wht_thb', 'payable_thb'],
      ...partners.map((r) => [r.name, r.kind, r.orders, r.gross_satang / 100, r.refunded_satang / 100, r.commission_satang / 100, r.clawback_satang / 100, r.paid_satang / 100, r.wht_satang / 100, r.payable_satang / 100])]);
    if (tab === 'late' && late?.length) downloadCsv('routte-late-redemptions.csv', [
      ['redeemed_at', 'venue', 'order_id', 'buyer_email', 'expired_at', 'after_expiry', 'closed_period', 'budget_thb', 'by_hand'],
      ...late.map((r) => [r.redeemed_at, r.venue, r.order_id, r.buyer_email, r.expires_at, r.after_expiry ? 'yes' : 'no', r.closed_start ? `${r.closed_start}..${r.closed_end}` : '', r.merchant_budget_satang / 100, r.manual ? 'yes' : 'no'])]);
  };
  const rows = tab === 'breakage' ? breakage : tab === 'partners' ? partners : late;

  return (
    <div className="space-y-4">
      <PageActions><Button size="sm" variant="outline" onClick={exportCsv} disabled={!rows?.length}>Export CSV</Button></PageActions>
      <MockBanner />
      <div className="flex gap-1 border-b hairline overflow-x-auto" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-xs font-mono-data uppercase tracking-[0.18em] whitespace-nowrap border-b-2 ${tab === t.id ? 'text-accent border-accent' : 'text-muted-foreground border-transparent hover:text-foreground'}`}>{t.label}</button>
        ))}
      </div>
      {tab !== 'late' && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-[11px] text-muted-foreground">{tab === 'breakage' ? 'Expired from' : 'Paid from'}<Input type="date" className="w-40" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="text-[11px] text-muted-foreground">to<Input type="date" className="w-40" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        </div>
      )}
      {error && <ErrorState message={error} onRetry={load} />}
      {!rows && !error && <LoadingState />}

      {tab === 'breakage' && breakage && (breakage.length === 0 ? <EmptyState title="No expired passes in this period." hint="Breakage appears once paid passes expire." /> : (
        <Table head={<><Th>Month</Th><Th>Route</Th><Th right>Passes expired</Th><Th right>Stops paid</Th><Th right>Unredeemed</Th><Th right>Breakage</Th><Th right>Budget kept</Th></>}>
          {breakage.map((r) => (
            <tr key={`${r.route_id}-${r.month}`} className="border-t hairline">
              <Td>{r.month.slice(0, 7)}</Td><Td>{r.route_title}</Td><Td right>{r.passes}</Td><Td right>{r.stops_paid}</Td><Td right>{r.stops_unredeemed}</Td>
              <Td right>{r.stops_paid ? `${Math.round((r.stops_unredeemed / r.stops_paid) * 100)}%` : '—'}</Td><Td right strong>{thb(r.unredeemed_satang)}</Td>
            </tr>
          ))}
        </Table>
      ))}

      {tab === 'partners' && partners && (partners.length === 0 ? <EmptyState title="No partner sales in this period." /> : (
        <>
          <Table head={<><Th>Partner</Th><Th right>Orders</Th><Th right>Sales</Th><Th right>Refunded</Th><Th right>Commission</Th><Th right>Clawbacks</Th><Th right>Paid out</Th><Th right>WHT</Th><Th right>Payable</Th></>}>
            {partners.map((r) => (
              <tr key={r.partner_id} className="border-t hairline">
                <Td>{r.name} <span className="text-muted-foreground uppercase text-[10px]">{r.kind}</span></Td><Td right>{r.orders}</Td><Td right>{thb(r.gross_satang)}</Td>
                <Td right>{r.refunded_satang ? thb(r.refunded_satang) : '—'}</Td><Td right>{thb(r.commission_satang)}</Td><Td right>{r.clawback_satang ? thb(r.clawback_satang) : '—'}</Td>
                <Td right>{thb(r.paid_satang)}</Td><Td right>{r.wht_satang ? thb(r.wht_satang) : '—'}</Td>
                <Td right strong><span className={r.payable_satang < 0 ? 'text-amber-600' : ''}>{thb(r.payable_satang)}</span></Td>
              </tr>
            ))}
          </Table>
          <p className="text-xs text-muted-foreground">Commission is after refunds. Payable is commission minus what has been paid out (gross, clawback lines included). Below zero means it comes off their next run.</p>
        </>
      ))}

      {tab === 'late' && late && (late.length === 0 ? <EmptyState title="Nothing late." hint="No redemption after expiry, or inside a closed payout period without being paid." /> : (
        <>
          <Table head={<><Th>Redeemed</Th><Th>Venue</Th><Th>Guest</Th><Th>Why it is here</Th><Th right>Merchant budget</Th></>}>
            {late.map((r) => (
              <tr key={r.id} className="border-t hairline">
                <Td>{new Date(r.redeemed_at).toLocaleString()}{r.manual ? ' · by hand' : ''}</Td><Td>{r.venue || r.poi_id.slice(0, 8)}</Td><Td>{r.buyer_email}</Td>
                <Td>
                  {r.after_expiry && <div className="text-amber-600">After the pass expired{r.expires_at ? ` (${new Date(r.expires_at).toLocaleDateString()})` : ''}</div>}
                  {r.closed_start && <div className="text-amber-600">Period {r.closed_start} → {r.closed_end} is closed and does not include it</div>}
                </Td>
                <Td right strong>{thb(r.merchant_budget_satang)}</Td>
              </tr>
            ))}
          </Table>
          <p className="text-xs text-muted-foreground">To pay a stop missed by a closed period, build a new merchant run (Payouts) over dates that cover it; stops already paid are never added twice.</p>
        </>
      ))}
    </div>
  );
};

export default AdminPassReports;
