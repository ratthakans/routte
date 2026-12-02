import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import {
  passApi, baht, type PassOrder, type PassRoute, type PassStop, type Partner, type Redemption, type OrderStatus,
} from '@/admin/passApi';
import { PageHead, MockBanner, selectCls } from '@/admin/PassBits';

const CLS: Record<OrderStatus, string> = {
  paid: 'bg-emerald-500/15 text-emerald-600', pending: 'bg-secondary text-muted-foreground',
  refunded: 'bg-amber-500/15 text-amber-600', cancelled: 'bg-secondary text-muted-foreground',
};

const AdminPassOrders = () => {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<OrderStatus | 'all'>('all');
  const [orders, setOrders] = useState<PassOrder[] | null>(null);
  const [reds, setReds] = useState<Redemption[]>([]);
  const [routes, setRoutes] = useState<PassRoute[]>([]);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [stopsBy, setStopsBy] = useState<Record<string, PassStop[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [o, r, p] = await Promise.all([passApi.listOrders(q, status), passApi.listRoutes(), passApi.listPartners()]);
      setOrders(o); setRoutes(r); setPartners(p);
      setReds(await passApi.listRedemptions(o.map((x) => x.id)));
      setStopsBy(Object.fromEntries(await Promise.all(r.map(async (x) => [x.id, await passApi.listStops(x.id)] as const))));
      setError(null);
    } catch (e) { setError((e as Error).message); }
  }, [q, status]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const routeOf = useMemo(() => new Map(routes.map((r) => [r.id, r])), [routes]);
  const partnerOf = useMemo(() => new Map(partners.map((p) => [p.id, p])), [partners]);

  const refund = async (o: PassOrder) => {
    const n = reds.filter((r) => r.order_id === o.id).length;
    if (!window.confirm(`Refund ${baht(o.amount_thb)} to ${o.buyer_email}?${n ? `\n\n${n} stop(s) were already redeemed.` : ''}\n\nThis returns the money on Stripe and ends the pass.`)) return;
    setBusy(o.id);
    try { await passApi.refundOrder(o.id); toast.success('Refunded'); await load(); } catch (e) { toast.error((e as Error).message); }
    setBusy(null);
  };

  return (
    <div className="p-4 md:p-6 max-w-4xl space-y-4">
      <PageHead title="Orders" hint="Every pass sold, with its redemptions per stop. Unredeemed stops on a paid pass are breakage." />
      <MockBanner />
      <div className="flex flex-wrap gap-2">
        <Input className="max-w-xs" placeholder="Email, name, ref code or order id" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className={`${selectCls} !w-40`} value={status} onChange={(e) => setStatus(e.target.value as OrderStatus | 'all')}>
          <option value="all">All statuses</option><option value="paid">Paid</option><option value="pending">Pending</option>
          <option value="refunded">Refunded</option><option value="cancelled">Cancelled</option>
        </select>
      </div>
      {error && <p className="text-sm text-destructive">Couldn't load: {error}</p>}
      {!orders && !error && <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />}
      {orders?.length === 0 && <p className="text-sm text-muted-foreground">No orders match.</p>}
      <ul className="space-y-2">
        {orders?.map((o) => {
          const stops = stopsBy[o.route_id] || [];
          const mine = reds.filter((r) => r.order_id === o.id);
          const partner = o.partner_id ? partnerOf.get(o.partner_id) : null;
          return (
            <li key={o.id} className="rounded-xl border hairline surface-1 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button className="text-left min-w-0" onClick={() => setOpen(open === o.id ? null : o.id)}>
                  <div className="text-sm font-semibold truncate">{o.buyer_name || o.buyer_email}</div>
                  <div className="text-xs text-muted-foreground truncate">
                    {o.buyer_email} · {routeOf.get(o.route_id)?.title_en || 'Route'} · {baht(o.amount_thb)} · {new Date(o.created_at).toLocaleDateString()}
                    {partner ? ` · via ${partner.name}` : o.ref_code ? ` · ref ${o.ref_code}` : ' · organic'}
                  </div>
                </button>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">{mine.length}/{stops.length || '?'} redeemed</span>
                  <span className={`text-[11px] px-2 py-0.5 rounded-full ${CLS[o.status]}`}>{o.status}</span>
                  {o.status === 'paid' && <Button size="sm" variant="outline" disabled={busy === o.id} onClick={() => refund(o)}>Refund</Button>}
                </div>
              </div>
              {open === o.id && (
                <ul className="text-xs divide-y hairline border-t hairline">
                  {stops.map((s) => {
                    const r = mine.find((x) => x.stop_id === String(s.position));
                    return (
                      <li key={s.position} className="py-1.5 flex justify-between gap-3">
                        <span>{s.position}. {s.poi_name || s.title_en || 'Stop'} · {s.time_slot}</span>
                        <span className={r ? 'text-emerald-600' : 'text-muted-foreground'}>{r ? `Redeemed ${new Date(r.redeemed_at).toLocaleString()}` : 'Not redeemed'}</span>
                      </li>
                    );
                  })}
                  {stops.length === 0 && <li className="py-1.5 text-muted-foreground">No stop data.</li>}
                  <li className="py-1.5 text-muted-foreground">Order {o.id}{o.stripe_session_id ? ` · Stripe ${o.stripe_session_id}` : ''}</li>
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export default AdminPassOrders;
