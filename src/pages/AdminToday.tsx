import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { PageActions } from '@/admin/ui';
import { Button } from '@/components/ui/button';

// Counters come from data that exists today. A slot is kept for the Route Pass KPIs
// (passes sold today, expiring in 7 days, refunds to review, payout due) — those
// tables arrive with the pass migration.
interface Counts { claims: number | null; deals: number | null; support: number | null; stories: number | null }

// The generated types don't know every table the admin reads.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sb = supabase as any;
const count = async (q: PromiseLike<{ count: number | null; error: unknown }>): Promise<number | null> => {
  const { count: n, error } = await q;
  return error ? null : n;
};

const Tile = ({ label, value, hint, to, loading }: { label: string; value: number | null; hint: string; to: string; loading: boolean }) => (
  <Link to={to} className="group rounded-xl border hairline surface-1 p-4 hover:border-accent/50 transition-colors block">
    <div className="text-[11px] font-mono-data uppercase tracking-wider text-muted-foreground">{label}</div>
    <div className="mt-1 flex items-end justify-between">
      <span className="text-3xl font-display font-bold tabular-nums">
        {loading ? <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /> : value ?? '—'}
      </span>
      <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-accent transition-colors" />
    </div>
    <div className="text-xs text-muted-foreground mt-1">{value === null && !loading ? "Couldn't load" : hint}</div>
  </Link>
);

const AdminToday = () => {
  const [c, setC] = useState<Counts>({ claims: null, deals: null, support: null, stories: null });
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const head = { count: 'exact', head: true } as const;
    const [claims, deals, support, stories] = await Promise.all([
      count(sb.from('poi_claims').select('id', head).eq('status', 'pending')),
      count(sb.from('deals').select('id', head).eq('status', 'pending')),
      count(sb.from('support_threads').select('id', head).eq('unread_admin', true)),
      count(sb.from('poi_story_submissions').select('id', head).eq('status', 'approved').is('checked_at', null)),
    ]);
    setC({ claims, deals, support, stories });
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-6">
      <PageActions><Button size="sm" variant="outline" onClick={load} disabled={loading}>Refresh</Button></PageActions>

      <section>
        <h2 className="text-[11px] font-mono-data uppercase tracking-wider text-muted-foreground mb-2">Needs a person</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Tile label="Venue claims" value={c.claims} hint="Waiting for approval" to="/admin/claims" loading={loading} />
          <Tile label="Perks & deals" value={c.deals} hint="Pending review" to="/admin/deals" loading={loading} />
          <Tile label="Support chat" value={c.support} hint="Threads with unread messages" to="/admin/support" loading={loading} />
          <Tile label="Stories" value={c.stories} hint="Published, not yet checked" to="/admin/stories" loading={loading} />
        </div>
      </section>

      <section>
        <h2 className="text-[11px] font-mono-data uppercase tracking-wider text-muted-foreground mb-2">Route Pass</h2>
        <div className="rounded-xl border border-dashed hairline p-6 text-sm text-muted-foreground">
          Passes sold today, passes expiring this week, refunds to review and the next payout due will show here once the Route Pass tables are live.
        </div>
      </section>
    </div>
  );
};

export default AdminToday;
