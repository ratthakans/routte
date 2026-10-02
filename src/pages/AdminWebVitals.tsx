import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Activity } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { fetchAll } from '@/lib/fetchAll';
import { Button } from '@/components/ui/button';

type Row = { metric_name: string; p50: number; p75: number; p95: number; count: number };

const goodThreshold: Record<string, { good: number; needs: number; unit: string }> = {
  LCP: { good: 2500, needs: 4000, unit: 'ms' },
  INP: { good: 200, needs: 500, unit: 'ms' },
  CLS: { good: 0.1, needs: 0.25, unit: '' },
  FCP: { good: 1800, needs: 3000, unit: 'ms' },
  TTFB: { good: 800, needs: 1800, unit: 'ms' },
};

const fmt = (n: number, unit: string) => unit === 'ms' ? `${Math.round(n)} ms` : n.toFixed(3);
const ratingColor = (name: string, p75: number) => {
  const t = goodThreshold[name]; if (!t) return 'text-muted-foreground';
  if (p75 <= t.good) return 'text-emerald-500';
  if (p75 <= t.needs) return 'text-amber-500';
  return 'text-red-500';
};

const percentile = (xs: number[], p: number) => {
  if (xs.length === 0) return 0;
  const sorted = [...xs].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor(p * sorted.length));
  return sorted[idx];
};

export default function AdminWebVitals() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [days, setDays] = useState(7);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const since = new Date(Date.now() - days * 86400_000).toISOString();
      // Paged — .limit(10000) still came back as 1000 rows (PostgREST's cap),
      // so the percentiles were computed from the newest 1000 samples only.
      const { data, error } = await fetchAll(() => supabase
        .from('web_vitals')
        .select('metric_name, metric_value')
        .gte('created_at', since)
        .order('created_at', { ascending: false })
        .order('id'), { maxRows: 50_000 });
      if (cancelled) return;
      if (error || !data) { setRows([]); setLoading(false); return; }
      const groups = new Map<string, number[]>();
      for (const r of data as any[]) {
        const arr = groups.get(r.metric_name) ?? [];
        arr.push(Number(r.metric_value));
        groups.set(r.metric_name, arr);
      }
      const out: Row[] = [];
      for (const [name, xs] of groups) {
        out.push({
          metric_name: name,
          p50: percentile(xs, 0.5),
          p75: percentile(xs, 0.75),
          p95: percentile(xs, 0.95),
          count: xs.length,
        });
      }
      out.sort((a, b) => a.metric_name.localeCompare(b.metric_name));
      setRows(out);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [days]);

  return (
    <div className="w-full">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <Activity className="w-5 h-5 text-primary" />
          <h1 className="text-2xl font-bold">Web Vitals</h1>
          <div className="ml-auto flex gap-2">
            {[1, 7, 30].map((d) => (
              <Button key={d} size="sm" variant={days === d ? 'default' : 'outline'} onClick={() => setDays(d)}>
                {d}d
              </Button>
            ))}
          </div>
        </div>

        <p className="text-sm text-muted-foreground mb-4">
          Sampled at 20% of sessions. p75 is the headline number Google uses for Core Web Vitals.
        </p>

        {loading ? (
          <div className="text-muted-foreground">Loading…</div>
        ) : rows.length === 0 ? (
          <div className="text-muted-foreground">No metrics yet for the last {days}d window.</div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            {rows.map((r) => {
              const t = goodThreshold[r.metric_name];
              return (
                <div key={r.metric_name} className="rounded-2xl border border-border bg-card p-4">
                  <div className="flex items-baseline justify-between mb-2">
                    <div className="text-sm font-semibold tracking-wide">{r.metric_name}</div>
                    <div className="text-xs text-muted-foreground">{r.count} samples</div>
                  </div>
                  <div className={`text-3xl font-bold ${ratingColor(r.metric_name, r.p75)}`}>
                    {fmt(r.p75, t?.unit ?? '')}
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-1">
                    p50 {fmt(r.p50, t?.unit ?? '')} · p95 {fmt(r.p95, t?.unit ?? '')}
                  </div>
                  {t && (
                    <div className="text-[10px] text-muted-foreground mt-2">
                      Good ≤ {fmt(t.good, t.unit)} · Poor &gt; {fmt(t.needs, t.unit)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
