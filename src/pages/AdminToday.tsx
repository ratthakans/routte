import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { PageActions, ErrorState } from '@/admin/ui';
import { Button } from '@/components/ui/button';
import { passApi, thb, type PassKpis } from '@/admin/passApi';
import { MockBanner } from '@/admin/PassBits';

// The legacy tiles (claims, deals, stories) are gone: Today is about the pass business.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sb = supabase as any;

const Tile = ({ label, value, hint, to, loading, warn }: { label: string; value: string | number | null; hint: string; to?: string; loading: boolean; warn?: boolean }) => {
  const body = (
    <>
      <div className="text-[11px] font-mono-data uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="mt-1 flex items-end justify-between">
        <span className={`text-3xl font-display font-bold tabular-nums ${warn ? 'text-amber-600' : ''}`}>
          {loading ? <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /> : value ?? '—'}
        </span>
        {to && <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-accent transition-colors" />}
      </div>
      <div className="text-xs text-muted-foreground mt-1">{value === null && !loading ? "Couldn't load" : hint}</div>
    </>
  );
  const cls = 'group rounded-xl border hairline surface-1 p-4 block';
  return to ? <Link to={to} className={`${cls} hover:border-accent/50 transition-colors`}>{body}</Link> : <div className={cls}>{body}</div>;
};

const AdminToday = () => {
  const [k, setK] = useState<PassKpis | null>(null);
  const [kError, setKError] = useState<string | null>(null);
  const [support, setSupport] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [supportLoading, setSupportLoading] = useState(true);

  // Independent loads: a slow support query must not hold the pass numbers back.
  const load = useCallback(() => {
    setLoading(true); setSupportLoading(true); setKError(null);
    passApi.kpis().then(setK, (e) => { setK(null); setKError((e as Error).message); }).finally(() => setLoading(false));
    Promise.resolve(sb.from('support_threads').select('id', { count: 'exact', head: true }).eq('unread_admin', true))
      .then((r: { count: number | null; error: unknown }) => setSupport(r.error ? null : r.count ?? 0), () => setSupport(null))
      .finally(() => setSupportLoading(false));
  }, []);
  useEffect(() => { load(); }, [load]);

  const pct = k && k.totalStops > 0 ? Math.round((k.redeemedStops / k.totalStops) * 100) : null;

  return (
    <div className="space-y-6">
      <PageActions><Button size="sm" variant="outline" onClick={load} disabled={loading}>Refresh</Button></PageActions>
      <MockBanner />
      {kError && <ErrorState message={kError} onRetry={load} />}

      <section>
        <h2 className="text-[11px] font-mono-data uppercase tracking-wider text-muted-foreground mb-2">Route Pass</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Tile label="Sold today" value={k ? k.soldToday : null} hint={k ? `${k.sold7} in the last 7 days` : 'Paid passes'} to="/admin/pass-orders" loading={loading} />
          <Tile label="Revenue, 7 days" value={k ? thb(k.revenue7Satang) : null} hint="Paid passes, before refunds" to="/admin/pass-orders" loading={loading} />
          <Tile label="Redeemed" value={pct === null ? (k ? '—' : null) : `${pct}%`} hint={k ? `${k.redeemedStops} of ${k.totalStops} stops on paid passes` : 'Stops redeemed'} to="/admin/pass-orders" loading={loading} />
          <Tile label="Breakage" value={k ? k.breakageStops : null} hint={k ? `${thb(k.breakageSatang)} of merchant budget unredeemed after expiry` : 'Unredeemed after expiry'} loading={loading} />
          <Tile label="Payout runs open" value={k ? k.unpaidRuns : null} hint="Draft or locked, not yet paid" to="/admin/pass-payouts" loading={loading} warn={!!k && k.unpaidRuns > 0} />
        </div>
      </section>

      <section>
        <h2 className="text-[11px] font-mono-data uppercase tracking-wider text-muted-foreground mb-2">Needs a person</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Tile label="Support chat" value={support} hint="Threads with unread messages" to="/admin/support" loading={supportLoading} warn={!!support} />
        </div>
      </section>
    </div>
  );
};

export default AdminToday;
