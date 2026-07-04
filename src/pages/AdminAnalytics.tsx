import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Users, Route as RouteIcon, MapPin, Star, Bookmark, Activity, TrendingUp, Heart,
  RotateCw, ExternalLink,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  ResponsiveContainer, LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid,
} from 'recharts';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

const ACCENT = 'hsl(24 95% 56%)';
const GRID = 'hsl(0 0% 100% / 0.06)';
const AXIS = 'hsl(0 0% 100% / 0.4)';

type Overview = {
  window_days: number; total_pois: number; active_pois: number; total_users: number;
  new_users_7d: number; total_reviews: number; saved_routes: number; routes: number;
  routes_7d: number; active_users: number; trips_completed: number;
};
type PopularPoi = { name: string; city: string; category: string; appearances: number; avg_rating: number | null; visits: number };
type DailyRow = { day: string; routes: number };
type CityRow = { city: string; routes: number };
type Funnel = { onboarding_completed: number; route_generated: number; stop_arrived: number; feedback_submitted: number };
type EventRow = { event: string; count: number };
type VibeRow = { vibe_type: string; impressions: number; taps: number; ctr: number };

const tooltipStyle = {
  background: 'hsl(222 30% 8%)', border: '1px solid hsl(0 0% 100% / 0.1)',
  borderRadius: 12, fontSize: 12, color: '#fff',
};

function Kpi({ icon: Icon, label, value, sub }: { icon: any; label: string; value: string | number; sub?: string }) {
  return (
    <Card className="bg-card/40 border-border/60">
      <CardContent className="p-4">
        <div className="flex items-center gap-2 text-muted-foreground mb-1.5">
          <Icon className="w-3.5 h-3.5" />
          <span className="text-[10px] font-mono-data uppercase tracking-wider">{label}</span>
        </div>
        <div className="text-2xl font-display font-bold text-foreground">{value}</div>
        {sub && <div className="text-[11px] text-muted-foreground mt-0.5">{sub}</div>}
      </CardContent>
    </Card>
  );
}

const Panel = ({ title, icon: Icon, children }: { title: string; icon: any; children: React.ReactNode }) => (
  <Card className="bg-card/40 border-border/60">
    <CardContent className="p-4">
      <div className="flex items-center gap-2 mb-4">
        <Icon className="w-4 h-4 text-accent" />
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      </div>
      {children}
    </CardContent>
  </Card>
);

const AdminAnalytics = () => {
  const navigate = useNavigate();
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [popular, setPopular] = useState<PopularPoi[]>([]);
  const [daily, setDaily] = useState<DailyRow[]>([]);
  const [cities, setCities] = useState<CityRow[]>([]);
  const [funnel, setFunnel] = useState<Funnel | null>(null);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [vibes, setVibes] = useState<VibeRow[]>([]);
  const [authError, setAuthError] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setAuthError(false);

    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      setAuthError(true);
      setLoading(false);
      return;
    }

    // New admin RPCs aren't in the generated Supabase types yet — cast to call them.
    const rpc = (name: string, args?: Record<string, unknown>) => (supabase.rpc as any)(name, args);
    const results = await Promise.all([
      rpc('admin_overview', { _days: days }),
      rpc('admin_popular_pois', { _limit: 25 }),
      rpc('admin_routes_daily', { _days: days }),
      rpc('admin_top_cities', { _days: days, _limit: 8 }),
      rpc('admin_funnel', { _days: days }),
      rpc('admin_event_counts', { _days: days }),
      rpc('admin_vibe_perf'),
    ]);
    const [ov, pop, dy, ct, fn, ev, vb] = results;

    const errors = results
      .map((r: { error?: { message?: string } | null }) => r.error)
      .filter((e): e is { message?: string } => Boolean(e));
    const isAuthError = errors.some((e) =>
      /jwt|expired|admin only/i.test(String(e.message ?? e)));
    if (isAuthError) {
      setAuthError(true);
      setLoading(false);
      return;
    }

    if (!ov.error) setOverview(ov.data as Overview);
    if (!pop.error) setPopular((pop.data as PopularPoi[]) || []);
    if (!dy.error) setDaily((dy.data as DailyRow[]) || []);
    if (!ct.error) setCities((ct.data as CityRow[]) || []);
    if (!fn.error) setFunnel(fn.data as Funnel);
    if (!ev.error) setEvents((ev.data as EventRow[]) || []);
    if (!vb.error) setVibes((vb.data as VibeRow[]) || []);

    if (errors.length > 0) {
      toast.error(`Failed to load some analytics: ${String(errors[0].message ?? 'unknown error')}`);
    } else {
      setLastUpdated(new Date());
    }
    setLoading(false);
  }, [days]);

  useEffect(() => { load(); }, [load]);

  const fmtDay = (d: string) => d.slice(5); // MM-DD
  const funnelRows = funnel ? [
    { label: 'Onboarded', value: funnel.onboarding_completed },
    { label: 'Generated route', value: funnel.route_generated },
    { label: 'Started trip', value: funnel.stop_arrived },
    { label: 'Gave feedback', value: funnel.feedback_submitted },
  ] : [];
  const funnelMax = Math.max(1, ...funnelRows.map((r) => r.value));

  return (
    <div className="min-h-screen w-full bg-background text-foreground">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => navigate('/admin')}><ArrowLeft className="w-4 h-4" /></Button>
            <div>
              <h1 className="text-xl font-display font-bold">Analytics</h1>
              <p className="text-xs text-muted-foreground">User behavior & popular places</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {lastUpdated && (
              <span className="text-[10px] text-muted-foreground tabular-nums">
                Updated {lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
            <Button variant="ghost" size="icon" onClick={() => load()} disabled={loading} aria-label="Refresh">
              <RotateCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
            <div className="flex gap-1 rounded-lg border border-border/60 p-0.5">
              {[7, 30, 90].map((d) => (
                <button key={d} onClick={() => setDays(d)}
                  className={`px-3 py-1 text-xs rounded-md transition-colors ${days === d ? 'bg-accent text-accent-foreground font-semibold' : 'text-muted-foreground hover:text-foreground'}`}>
                  {d}d
                </button>
              ))}
            </div>
          </div>
        </div>

        {loading && <div className="text-center text-muted-foreground py-20 text-sm">Loading…</div>}

        {!loading && authError && (
          <div className="flex flex-col items-center justify-center py-24 gap-4 text-center">
            <p className="text-sm text-muted-foreground">Session expired or unauthorized</p>
            <Button onClick={() => navigate('/admin/login')}>Log in again</Button>
          </div>
        )}

        {!loading && !authError && (
          <div className="space-y-5">
            {/* KPIs */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              <Kpi icon={Users} label="Active users" value={overview?.active_users ?? 0} sub={`last ${days}d`} />
              <Kpi icon={RouteIcon} label="Routes" value={overview?.routes ?? 0} sub={`${overview?.routes_7d ?? 0} this week`} />
              <Kpi icon={Activity} label="Trips" value={overview?.trips_completed ?? 0} sub={`stops done ${days}d`} />
              <Kpi icon={Users} label="Users" value={overview?.total_users ?? 0} sub={`+${overview?.new_users_7d ?? 0} this week`} />
              <Kpi icon={Bookmark} label="Saved routes" value={overview?.saved_routes ?? 0} />
              <Kpi icon={Star} label="Reviews" value={overview?.total_reviews ?? 0} />
            </div>

            {/* Routes/day + Top cities */}
            <div className="grid lg:grid-cols-2 gap-5">
              <Panel title="Routes per day" icon={TrendingUp}>
                <ResponsiveContainer width="100%" height={220}>
                  <LineChart data={daily} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
                    <CartesianGrid stroke={GRID} vertical={false} />
                    <XAxis dataKey="day" tickFormatter={fmtDay} tick={{ fontSize: 10, fill: AXIS }} interval="preserveStartEnd" />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: AXIS }} />
                    <Tooltip contentStyle={tooltipStyle} labelFormatter={fmtDay} />
                    <Line type="monotone" dataKey="routes" stroke={ACCENT} strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </Panel>

              <Panel title="Top cities" icon={MapPin}>
                {cities.length === 0 ? <Empty /> : (
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={cities} layout="vertical" margin={{ top: 0, right: 12, bottom: 0, left: 10 }}>
                      <CartesianGrid stroke={GRID} horizontal={false} />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10, fill: AXIS }} />
                      <YAxis type="category" dataKey="city" width={110} tick={{ fontSize: 10, fill: AXIS }}
                        tickFormatter={(c: string) => c.split(',')[0]} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Bar dataKey="routes" fill={ACCENT} radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </Panel>
            </div>

            {/* Popular POIs */}
            <Panel title="Popular places" icon={Heart}>
              {popular.length === 0 ? <Empty /> : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground border-b border-border/60">
                        <th className="text-left font-medium py-2 pr-2">#</th>
                        <th className="text-left font-medium py-2 pr-2">Place</th>
                        <th className="text-left font-medium py-2 pr-2 hidden sm:table-cell">City</th>
                        <th className="text-right font-medium py-2 px-2">In routes</th>
                        <th className="text-right font-medium py-2 px-2 hidden sm:table-cell">Visited</th>
                        <th className="text-right font-medium py-2 pl-2">Rating</th>
                      </tr>
                    </thead>
                    <tbody>
                      {popular.map((p, i) => (
                        <tr key={`${p.name}-${i}`}
                          onClick={() => window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.name} ${p.city}`)}`, '_blank', 'noopener,noreferrer')}
                          className="group border-b border-border/30 last:border-0 cursor-pointer hover:bg-white/5 transition-colors">
                          <td className="py-2 pr-2 text-muted-foreground tabular-nums">{i + 1}</td>
                          <td className="py-2 pr-2">
                            <div className="flex items-center gap-1.5 max-w-[200px]">
                              <span className="font-medium text-foreground truncate">{p.name}</span>
                              <ExternalLink className="w-3 h-3 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                            </div>
                            <div className="text-[11px] text-muted-foreground">{p.category}</div>
                          </td>
                          <td className="py-2 pr-2 text-muted-foreground hidden sm:table-cell">{p.city.split(',')[0]}</td>
                          <td className="py-2 px-2 text-right tabular-nums font-semibold text-accent">{p.appearances}</td>
                          <td className="py-2 px-2 text-right tabular-nums text-muted-foreground hidden sm:table-cell">{p.visits}</td>
                          <td className="py-2 pl-2 text-right tabular-nums">{p.avg_rating ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>

            {/* Funnel + Events + Vibes */}
            <div className="grid lg:grid-cols-3 gap-5">
              <Panel title="Funnel" icon={Activity}>
                <div className="space-y-3">
                  {funnelRows.map((r) => (
                    <div key={r.label}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-muted-foreground">{r.label}</span>
                        <span className="font-semibold text-foreground tabular-nums">{r.value}</span>
                      </div>
                      <div className="h-2 rounded-full bg-white/5 overflow-hidden">
                        <div className="h-full rounded-full bg-accent" style={{ width: `${(r.value / funnelMax) * 100}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </Panel>

              <Panel title="Top events" icon={Activity}>
                {events.length === 0 ? <Empty /> : (
                  <div className="space-y-2">
                    {events.slice(0, 8).map((e) => (
                      <div key={e.event} className="flex justify-between text-xs">
                        <span className="text-muted-foreground truncate">{e.event}</span>
                        <span className="font-semibold text-foreground tabular-nums">{e.count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </Panel>

              <Panel title="Vibe performance" icon={TrendingUp}>
                {vibes.length === 0 ? <Empty /> : (
                  <div className="space-y-2">
                    {vibes.slice(0, 8).map((v) => (
                      <div key={v.vibe_type} className="flex justify-between items-center text-xs">
                        <span className="text-muted-foreground truncate capitalize">{v.vibe_type}</span>
                        <span className="text-foreground tabular-nums">{v.taps}/{v.impressions} <span className="text-accent font-semibold">({v.ctr}%)</span></span>
                      </div>
                    ))}
                  </div>
                )}
              </Panel>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const Empty = () => <div className="text-center text-xs text-muted-foreground py-12">No data yet</div>;

export default AdminAnalytics;
