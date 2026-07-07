import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronLeft, Loader2, AlertTriangle, TicketCheck, Users, Store, TrendingUp } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

const rpc = (name: string, args?: Record<string, unknown>) => (supabase.rpc as any)(name, args);

interface Overview {
  scans: number; confirmed: number; members: number; venues: number;
  est_saved: number; daily: { d: string; confirmed: number }[];
}
interface Anomalies {
  repeat_members: { venue: string; user_id: string; n: number }[];
  venue_spikes: { venue: string; n: number }[];
}

const WINDOWS = [7, 30, 90] as const;

const AdminRedemptions = () => {
  const navigate = useNavigate();
  const [days, setDays] = useState<number>(30);
  const [ov, setOv] = useState<Overview | null>(null);
  const [an, setAn] = useState<Anomalies | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const [o, a] = await Promise.all([
        rpc('admin_redemption_overview', { _days: days }),
        rpc('admin_redemption_anomalies', { _hours: 24 }),
      ]);
      if (o.error) toast.error(o.error.message);
      const od = o.data as any;
      if (od?.error) toast.error(od.error);
      else setOv(od);
      // Only accept a well-formed anomalies payload; an error-shaped object
      // (e.g. {error:'forbidden'} after a mid-session role change) must not
      // reach render, where `.repeat_members.length` would throw.
      const ad = a.data as any;
      setAn(a.error || ad?.error || !ad?.repeat_members ? null : ad);
      setLoading(false);
    })();
  }, [days]);

  const kpis = ov ? [
    { icon: TicketCheck, label: 'Confirmed', value: ov.confirmed },
    { icon: TrendingUp, label: 'Saved for members', value: `฿${(ov.est_saved || 0).toLocaleString()}` },
    { icon: Users, label: 'Members', value: ov.members },
    { icon: Store, label: 'Venues', value: ov.venues },
  ] : [];

  const maxDay = ov ? Math.max(1, ...ov.daily.map((d) => d.confirmed)) : 1;
  const anomalyCount = (an?.repeat_members?.length || 0) + (an?.venue_spikes?.length || 0);

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-5xl mx-auto px-5 py-6">
        <button onClick={() => navigate('/admin')} className="inline-flex items-center gap-1 text-[11px] font-mono-data uppercase tracking-[0.18em] text-muted-foreground hover:text-accent mb-4">
          <ChevronLeft className="w-3.5 h-3.5" /> Admin
        </button>

        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mb-6 flex items-end justify-between">
          <div>
            <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent mb-1">Analytics</p>
            <h1 className="font-display font-bold text-3xl text-foreground">Redemptions</h1>
          </div>
          <div className="flex gap-1">
            {WINDOWS.map((w) => (
              <button key={w} onClick={() => setDays(w)}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono-data ${days === w ? 'bg-gradient-accent text-accent-foreground' : 'surface-2 border hairline text-muted-foreground'}`}>
                {w}d
              </button>
            ))}
          </div>
        </motion.div>

        {loading ? (
          <div className="text-center py-16 text-muted-foreground"><Loader2 className="w-5 h-5 animate-spin inline mr-2" /> Loading…</div>
        ) : (
          <div className="space-y-6">
            {/* KPIs */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {kpis.map((k) => (
                <div key={k.label} className="surface-1 border hairline rounded-xl p-4">
                  <div className="flex items-center gap-1.5 text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground">
                    <k.icon className="w-3 h-3" /> {k.label}
                  </div>
                  <p className="text-2xl font-display font-bold text-foreground mt-1 tabular-nums">{k.value}</p>
                </div>
              ))}
            </div>

            {/* Daily bars */}
            <div className="surface-1 border hairline rounded-xl p-5">
              <h2 className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-muted-foreground mb-4">Confirmed per day</h2>
              {ov && ov.daily.length > 0 ? (
                <div className="flex items-end gap-1 h-32">
                  {ov.daily.map((d) => (
                    <div key={d.d} className="flex-1 flex flex-col items-center justify-end gap-1 group">
                      <span className="text-[9px] text-muted-foreground opacity-0 group-hover:opacity-100">{d.confirmed}</span>
                      <div className="w-full rounded-t bg-gradient-accent" style={{ height: `${(d.confirmed / maxDay) * 100}%`, minHeight: d.confirmed ? 3 : 0 }} />
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground text-center py-6">No confirmed redemptions in this window.</p>
              )}
            </div>

            {/* Anomalies */}
            <div className="surface-1 border hairline rounded-xl p-5">
              <div className="flex items-center gap-2 mb-4">
                <AlertTriangle className={`w-4 h-4 ${anomalyCount ? 'text-amber-400' : 'text-muted-foreground'}`} />
                <h2 className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-muted-foreground">Anomalies · last 24h</h2>
              </div>
              {anomalyCount === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing unusual.</p>
              ) : (
                <div className="space-y-4">
                  {(an?.repeat_members.length || 0) > 0 && (
                    <div>
                      <p className="text-[11px] font-bold text-foreground mb-2">Repeat member at a venue (≥3)</p>
                      <div className="space-y-1.5">
                        {an!.repeat_members.map((r, i) => (
                          <div key={i} className="flex items-center justify-between text-xs">
                            <span className="text-foreground">{r.venue || r.user_id.slice(0, 8)}</span>
                            <span className="font-mono-data text-amber-400">{r.n}× · {r.user_id.slice(0, 8)}…</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {(an?.venue_spikes.length || 0) > 0 && (
                    <div>
                      <p className="text-[11px] font-bold text-foreground mb-2">Venue spike (≥20)</p>
                      <div className="space-y-1.5">
                        {an!.venue_spikes.map((r, i) => (
                          <div key={i} className="flex items-center justify-between text-xs">
                            <span className="text-foreground">{r.venue}</span>
                            <span className="font-mono-data text-amber-400">{r.n} redemptions</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminRedemptions;
