import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import {
  passApi, thb, satangFromBaht, bahtFromSatang, REFUND_ERRORS,
  type OrderRow, type PassRoute, type PassStop, type Partner, type Redemption, type OrderStatus,
} from '@/admin/passApi';
import { MockBanner, selectCls, InlineError, AuditTrail, ShowingMore } from '@/admin/PassBits';
import { ReasonDialog } from '@/admin/ReasonDialog';
import { useConfirm } from '@/admin/useConfirm';
import { LoadingState, ErrorState, EmptyState, PAGE_SIZE } from '@/admin/ui';

const CLS: Record<OrderStatus, string> = {
  paid: 'bg-emerald-500/15 text-emerald-600', pending: 'bg-secondary text-muted-foreground', expired: 'bg-secondary text-muted-foreground',
  refunded: 'bg-amber-500/15 text-amber-600', cancelled: 'bg-secondary text-muted-foreground',
};

const RefundDialog = ({ order, redeemed, onClose, onDone }: { order: OrderRow; redeemed: number; onClose: () => void; onDone: () => void }) => {
  const left = order.amount_satang - order.refunded_satang;
  const [amount, setAmount] = useState(bahtFromSatang(left));
  const [reason, setReason] = useState('');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sat = satangFromBaht(amount);
  const full = sat === left;
  const valid = sat > 0 && sat <= left && reason.trim().length >= 3 && typed.trim() === 'REFUND';

  const go = async () => {
    setBusy(true); setError(null);
    try {
      const r = await passApi.refundOrder(order.id, full ? undefined : sat, reason.trim());
      // The server reports the order's cumulative refunded total; say what THIS refund was.
      toast.success(`Refunded ${thb(full ? left : sat)}${r.full ? ' — pass ended' : ` · ${thb(r.refundedTotalSatang)} refunded in total`}`); onDone();
    } catch (e) {
      const code = (e as { code?: string }).code || (e as Error).message;
      setError(REFUND_ERRORS[code] || `Refund failed: ${(e as Error).message}`);
    }
    setBusy(false);
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Refund {order.buyer_name || order.buyer_email}</DialogTitle>
          <DialogDescription>Returns money to the buyer's card through Stripe. It cannot be undone.</DialogDescription>
        </DialogHeader>
        <dl className="rounded-lg border hairline divide-y hairline text-sm">
          {[['Buyer', order.buyer_email], ['Paid', thb(order.amount_satang)], ['Already refunded', thb(order.refunded_satang)], ['Can refund up to', thb(left)],
            ['Stops redeemed', `${redeemed}`],
            ['Effect', full ? 'Full refund — the pass ends' : 'Partial refund — the pass stays valid']].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 px-3 py-2"><dt className="text-muted-foreground">{k}</dt><dd className="font-medium text-right break-words">{v}</dd></div>
          ))}
        </dl>
        {redeemed > 0 && <p className="text-xs text-amber-600">{redeemed} stop(s) were already redeemed: merchants keep their payout for those.</p>}
        <p className="text-xs text-muted-foreground">The partner's commission on this order shrinks with the refund. If it was already in a locked or paid payout run, a clawback line is taken off their next run.</p>
        <div className="space-y-3">
          <label className="block space-y-1"><span className="text-xs text-muted-foreground">Amount (฿)</span>
            <Input type="number" min={0} step="0.5" value={amount} onChange={(e) => setAmount(e.target.value)} className="text-base" /></label>
          <label className="block space-y-1"><span className="text-xs text-muted-foreground">Reason (required, kept in the history)</span>
            <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Guest cancelled, flight changed" className="text-base" /></label>
          <label className="block space-y-1"><span className="text-xs text-muted-foreground">Type <b>REFUND</b> to confirm</span>
            <Input value={typed} onChange={(e) => setTyped(e.target.value)} className="text-base" aria-label="Type REFUND to confirm" /></label>
        </div>
        <InlineError message={error} />
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={!valid || busy} onClick={go}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : `Refund ${sat > 0 && sat <= left ? thb(sat) : ''}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const AdminPassOrders = () => {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<OrderStatus | 'all'>('all');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [rows, setRows] = useState<OrderRow[] | null>(null);
  const [total, setTotal] = useState(0);
  const [routes, setRoutes] = useState<PassRoute[]>([]);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [stopsBySlug, setStopsBySlug] = useState<Record<string, PassStop[]>>({});
  const [reds, setReds] = useState<Redemption[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const confirm = useConfirm();
  const [refunding, setRefunding] = useState<OrderRow | null>(null);
  const [fix, setFix] = useState<{ order: OrderRow; stop: PassStop; redemption: Redemption | null } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [auditKey, setAuditKey] = useState(0);

  const load = useCallback(async () => {
    try {
      const [res, r, p] = await Promise.all([passApi.listOrders(q, status, limit, 0), passApi.listRoutes(), passApi.listPartners()]);
      setRows(res.rows); setTotal(res.total); setRoutes(r); setPartners(p);
      const sb: Record<string, PassStop[]> = {};
      await Promise.all(r.map(async (x) => { sb[x.slug] = await passApi.listStops(x.id); }));
      setStopsBySlug(sb); setError(null);
    } catch (e) { setError((e as Error).message); }
  }, [q, status, limit]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  useEffect(() => { setLimit(PAGE_SIZE); }, [q, status]);
  useEffect(() => { if (open) passApi.listRedemptions(open).then(setReds, () => setReds([])); }, [open, rows]);

  const refreshReds = (id: string) => passApi.listRedemptions(id).then(setReds, () => setReds([]));
  const resend = async (o: OrderRow) => {
    setActionError(null);
    if (!(await confirm({ title: 'Resend the wallet link?', description: 'Emails the buyer their pass links again.',
      details: [{ label: 'To', value: o.buyer_email }], confirmLabel: 'Send email' }))) return;
    try { await passApi.resendLink(o.id); toast.success('Link sent'); setAuditKey((k) => k + 1); }
    catch (e) { setActionError((e as Error).message); }
  };
  const PAYOUT_NOTE: Record<string, string> = {
    line_removed: ' The merchant payout line was removed.', clawback_queued: ' The merchant was already in a locked or paid run: a clawback is queued for their next run.',
    needs_payout_fix: ' This stop had a clawback that was already netted: the merchant payout needs a manual correction.',
  };

  const routeBySlug = useMemo(() => new Map(routes.map((r) => [r.slug, r])), [routes]);
  const partnerByRef = useMemo(() => new Map(partners.map((p) => [p.ref_code, p])), [partners]);

  return (
    <div className="space-y-4">
      <MockBanner />
      <div className="flex flex-wrap gap-2">
        <Input className="max-w-xs" placeholder="Email, ref code or order id" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search orders" />
        <select className={`${selectCls} !w-40`} value={status} onChange={(e) => setStatus(e.target.value as OrderStatus | 'all')} aria-label="Status">
          <option value="all">All statuses</option><option value="paid">Paid</option><option value="pending">Pending</option>
          <option value="expired">Expired</option><option value="refunded">Refunded</option><option value="cancelled">Cancelled</option>
        </select>
      </div>
      {error && <ErrorState message={error} onRetry={load} />}
      {!rows && !error && <LoadingState />}
      {rows?.length === 0 && <EmptyState title="No orders match." />}
      <ul className="space-y-2">
        {rows?.map((o) => {
          const stops = stopsBySlug[o.route_slug] || [];
          const partner = o.ref_code ? partnerByRef.get(o.ref_code) : null;
          const canRefund = o.status === 'paid' && o.amount_satang - o.refunded_satang > 0;
          return (
            <li key={o.id} className="rounded-xl border hairline surface-1 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button className="text-left min-w-0" onClick={() => setOpen(open === o.id ? null : o.id)} aria-expanded={open === o.id}>
                  <div className="text-sm font-semibold truncate">{o.buyer_name || o.buyer_email}</div>
                  <div className="text-xs text-muted-foreground truncate">
                    {o.buyer_email} · {routeBySlug.get(o.route_slug)?.title_en || o.route_slug} · {thb(o.amount_satang)}
                    {o.refunded_satang > 0 ? ` (refunded ${thb(o.refunded_satang)})` : ''} · {new Date(o.created_at).toLocaleDateString()}
                    {partner ? ` · via ${partner.name}` : o.ref_code ? ` · ref ${o.ref_code}` : ' · organic'}
                  </div>
                </button>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">{o.redeemed_stops}/{stops.length || '?'} redeemed</span>
                  <span className={`text-[11px] px-2 py-0.5 rounded-full ${CLS[o.status]}`}>{o.status}</span>
                </div>
              </div>
              {open === o.id && (
                <div className="space-y-3 border-t hairline pt-2">
                  <ul className="text-xs divide-y hairline">
                    {stops.map((s) => {
                      const r = reds.find((x) => x.stop_id === s.id && x.status === 'confirmed');
                      return (
                        <li key={s.id} className="py-1.5 flex justify-between gap-3">
                          <span>{s.position}. {s.poi_name || s.title_en || 'Stop'} · {s.time_slot}</span>
                          <span className="flex items-center gap-2">
                            <span className={r ? 'text-emerald-600' : 'text-muted-foreground'}>
                              {r ? `Redeemed ${new Date(r.redeemed_at).toLocaleString()}${r.manual ? ' · by hand' : ''}` : 'Not redeemed'}
                            </span>
                            {r && <Button size="sm" variant="ghost" className="h-7 text-destructive" onClick={() => setFix({ order: o, stop: s, redemption: r })}>Void…</Button>}
                            {!r && o.status === 'paid' && <Button size="sm" variant="ghost" className="h-7" onClick={() => setFix({ order: o, stop: s, redemption: null })}>Redeem by hand…</Button>}
                          </span>
                        </li>
                      );
                    })}
                    {stops.length === 0 && <li className="py-1.5 text-muted-foreground">No stop data.</li>}
                  </ul>
                  <div className="text-xs text-muted-foreground">Order {o.id}{o.paid_at ? ` · paid ${new Date(o.paid_at).toLocaleString()}` : ''}{o.expires_at ? ` · expires ${new Date(o.expires_at).toLocaleDateString()}` : ''}{o.partner_commission_satang ? ` · partner commission ${thb(o.partner_commission_satang)}` : ''}</div>
                  <AuditTrail kind="pass_order" id={o.id} refreshKey={auditKey} />
                  <InlineError message={actionError} />
                  <div className="flex flex-wrap justify-end gap-2">
                    {o.status === 'paid' && <Button size="sm" variant="outline" onClick={() => resend(o)}>Resend link…</Button>}
                    {canRefund && <Button size="sm" variant="outline" className="text-destructive" onClick={() => setRefunding(o)}>Refund…</Button>}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {rows && rows.length > 0 && <ShowingMore shown={rows.length} total={total} onMore={() => setLimit((n) => n + PAGE_SIZE)} />}
      {fix && (
        <ReasonDialog
          title={fix.redemption ? 'Void this redemption?' : 'Redeem this stop by hand?'}
          description={fix.redemption
            ? 'The stop counts as not redeemed again and the guest can redeem it. The merchant is not paid for it.'
            : 'Marks the stop redeemed without the guest screen (their phone failed and the venue could not enter the pass ref). The merchant is paid for it.'}
          details={[['Guest', fix.order.buyer_email], ['Stop', `${fix.stop.position}. ${fix.stop.poi_name || fix.stop.title_en}`], ['Merchant budget', thb(fix.stop.merchant_budget_satang)]]}
          confirmLabel={fix.redemption ? 'Void redemption' : 'Redeem stop'} destructive={!!fix.redemption}
          onClose={() => setFix(null)}
          onConfirm={async (reason) => {
            const res = fix.redemption ? await passApi.voidRedemption(fix.redemption.id, reason) : await passApi.manualRedeem(fix.order.id, fix.stop.id, reason);
            toast.success(`${fix.redemption ? 'Redemption voided' : 'Stop redeemed'}.${PAYOUT_NOTE[res.payout] ?? ''}`);
            setFix(null); setAuditKey((k) => k + 1); await refreshReds(fix.order.id); load();
          }}
        />
      )}
      {refunding && (
        <RefundDialog order={refunding} redeemed={refunding.redeemed_stops} onClose={() => setRefunding(null)}
          onDone={() => { setRefunding(null); setAuditKey((k) => k + 1); load(); }} />
      )}
    </div>
  );
};

export default AdminPassOrders;
