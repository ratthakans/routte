import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, RotateCw, Download, TrendingUp, Users, Route as RouteIcon, Ticket, Sparkles, Building2, KeyRound, Trash2, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

const ACCENT = 'hsl(24 95% 56%)';
const GRID = 'hsl(0 0% 100% / 0.06)';
const AXIS = 'hsl(0 0% 100% / 0.4)';
const tooltipStyle = { background: 'hsl(222 30% 8%)', border: '1px solid hsl(0 0% 100% / 0.1)', borderRadius: 12, fontSize: 12, color: '#fff' };

const rpc = (name: string, args?: Record<string, unknown>) => (supabase.rpc as any)(name, args);

type Intel = {
  generated_at: string;
  window_days: number;
  k_anonymity: number;
  totals: { trips: number; generations: number; redemptions: number; baht_saved: number; active_users: number };
  top_cities: { city: string; activity: number; users: number }[];
  engagement: Record<string, number>;
  daypart: Record<string, number>;
  transport: Record<string, number>;
};

const WINDOWS = [7, 30, 90] as const;

function Kpi({ icon: Icon, label, value }: { icon: any; label: string; value: string | number }) {
  return (
    <Card className="bg-card/40 border-border/60">
      <CardContent className="p-4">
        <div className="flex items-center gap-2 text-muted-foreground mb-1.5">
          <Icon className="w-4 h-4" /><span className="text-[11px] uppercase tracking-wider">{label}</span>
        </div>
        <p className="text-2xl font-display font-bold tabular-nums text-foreground">{value}</p>
      </CardContent>
    </Card>
  );
}

type LeadRow = { id: string; org: string; email: string; contact_name: string | null; use_case: string | null; plan: string | null; cities: string[] | null; status: string; created_at: string };
type KeyRow = { id: string; org: string; key_prefix: string; plan: string; active: boolean; created_at: string; last_used_at: string | null; call_count: number };

const AdminMarket = () => {
  const navigate = useNavigate();
  const [days, setDays] = useState<number>(30);
  const [data, setData] = useState<Intel | null>(null);
  const [loading, setLoading] = useState(true);
  const [leads, setLeads] = useState<LeadRow[]>([]);
  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [newOrg, setNewOrg] = useState('');
  const [minted, setMinted] = useState<string | null>(null);
  const [snapCount, setSnapCount] = useState<number | null>(null);

  const loadKeys = useCallback(async () => {
    const [{ data: k }, { data: snaps }] = await Promise.all([
      rpc('list_data_api_keys'),
      rpc('list_report_snapshots', { p_limit: 52 }),
    ]);
    setKeys((k as KeyRow[]) || []);
    setSnapCount(Array.isArray(snaps) ? snaps.length : 0);
  }, []);

  const mintKey = async () => {
    if (!newOrg.trim()) { toast.error('Add a partner name.'); return; }
    const { data: res, error } = await rpc('mint_data_api_key', { p_org: newOrg, p_plan: 'api' });
    if (error || !res?.ok) { toast.error(error?.message || 'Could not mint.'); return; }
    setMinted(res.key); setNewOrg(''); loadKeys();
  };

  const setLeadStatus = async (id: string, status: string) => {
    setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, status } : l)));
    const { error } = await rpc('update_data_access_status', { p_id: id, p_status: status });
    if (error) { toast.error(error.message); return; }
    toast.success(`Marked ${status}`);
  };

  const revokeKey = async (id: string) => {
    if (!window.confirm('Revoke this key? API calls with it will start failing immediately.')) return;
    const { error } = await rpc('revoke_data_api_key', { p_id: id });
    if (error) { toast.error(error.message); return; }
    toast.success('Key revoked'); loadKeys();
  };

  const load = useCallback(async (d: number) => {
    setLoading(true);
    const [{ data: res, error }, { data: reqs }] = await Promise.all([
      rpc('market_intelligence', { p_days: d, p_k: 1 }),
      rpc('list_data_access_requests'),
    ]);
    setLoading(false);
    if (error) { toast.error(error.message === 'forbidden' ? 'Admin access only.' : error.message); return; }
    setData(res as Intel);
    setLeads((reqs as LeadRow[]) || []);
  }, []);

  useEffect(() => { load(days); }, [days, load]);
  useEffect(() => { loadKeys(); }, [loadKeys]);

  const exportCsv = () => {
    if (!data) return;
    const lines: string[] = [];
    lines.push('Routte Market Intelligence');
    lines.push(`generated_at,${data.generated_at}`);
    lines.push(`window_days,${data.window_days}`);
    lines.push(`k_anonymity,${data.k_anonymity}`);
    lines.push('');
    lines.push('metric,value');
    Object.entries(data.totals).forEach(([k, v]) => lines.push(`${k},${v}`));
    lines.push('');
    lines.push('city,activity,users');
    data.top_cities.forEach((c) => lines.push(`${c.city},${c.activity},${c.users}`));
    lines.push('');
    lines.push('section,key,count');
    Object.entries(data.engagement).forEach(([k, v]) => lines.push(`engagement,${k},${v}`));
    Object.entries(data.daypart).forEach(([k, v]) => lines.push(`daypart,${k},${v}`));
    Object.entries(data.transport).forEach(([k, v]) => lines.push(`transport,${k},${v}`));
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `routte-market-intel-${days}d.csv`; a.click();
    URL.revokeObjectURL(url);
    toast.success('CSV exported');
  };

  const barData = (obj: Record<string, number> | undefined) =>
    Object.entries(obj || {}).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-5xl mx-auto px-5 py-6">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => navigate('/admin')}><ArrowLeft className="w-5 h-5" /></Button>
            <div>
              <h1 className="text-2xl font-display font-bold tracking-tight flex items-center gap-2"><TrendingUp className="w-5 h-5 text-accent" /> Market Intelligence</h1>
              <p className="text-[12px] text-muted-foreground">Anonymized platform demand — the data product you sell to tourism boards & chains.</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => load(days)}><RotateCw className="w-4 h-4 mr-1.5" /> Refresh</Button>
            <Button size="sm" onClick={exportCsv} disabled={!data}><Download className="w-4 h-4 mr-1.5" /> Export CSV</Button>
          </div>
        </div>

        {/* Window tabs */}
        <div className="mt-4 flex gap-2">
          {WINDOWS.map((d) => (
            <button key={d} onClick={() => setDays(d)}
              className={`px-4 h-9 rounded-lg text-[13px] font-semibold transition-colors ${days === d ? 'bg-accent text-accent-foreground' : 'bg-card/40 border border-border/60 text-muted-foreground'}`}>
              {d} days
            </button>
          ))}
        </div>

        {loading ? (
          <div className="py-24 text-center text-muted-foreground">Loading…</div>
        ) : !data ? (
          <div className="py-24 text-center text-muted-foreground">No data.</div>
        ) : (
          <>
            {/* Totals */}
            <div className="mt-5 grid grid-cols-2 md:grid-cols-5 gap-3">
              <Kpi icon={RouteIcon} label="Trips" value={data.totals.trips.toLocaleString()} />
              <Kpi icon={Sparkles} label="Generations" value={data.totals.generations.toLocaleString()} />
              <Kpi icon={Ticket} label="Redemptions" value={data.totals.redemptions.toLocaleString()} />
              <Kpi icon={TrendingUp} label="฿ Saved (GMV proxy)" value={`฿${data.totals.baht_saved.toLocaleString()}`} />
              <Kpi icon={Users} label="Active users" value={data.totals.active_users.toLocaleString()} />
            </div>

            {/* Top cities */}
            <Card className="mt-4 bg-card/40 border-border/60">
              <CardContent className="p-5">
                <div className="flex items-center gap-2 mb-3"><Building2 className="w-4 h-4 text-accent" /><h2 className="text-sm font-display font-bold">Demand by city</h2><span className="text-[11px] text-muted-foreground">(≥{data.k_anonymity} users)</span></div>
                {data.top_cities.length ? (
                  <ResponsiveContainer width="100%" height={Math.max(120, data.top_cities.length * 40)}>
                    <BarChart data={data.top_cities} layout="vertical" margin={{ left: 8, right: 16 }}>
                      <CartesianGrid stroke={GRID} horizontal={false} />
                      <XAxis type="number" stroke={AXIS} fontSize={11} />
                      <YAxis type="category" dataKey="city" stroke={AXIS} fontSize={11} width={90} />
                      <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'hsl(0 0% 100% / 0.04)' }} />
                      <Bar dataKey="activity" fill={ACCENT} radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : <p className="text-xs text-muted-foreground py-6 text-center">No city meets the anonymity threshold yet.</p>}
              </CardContent>
            </Card>

            {/* Breakdowns */}
            <div className="mt-4 grid md:grid-cols-3 gap-3">
              {[
                { title: 'Engagement', obj: data.engagement },
                { title: 'Time of day', obj: data.daypart },
                { title: 'Transport', obj: data.transport },
              ].map(({ title, obj }) => (
                <Card key={title} className="bg-card/40 border-border/60">
                  <CardContent className="p-5">
                    <h3 className="text-sm font-display font-bold mb-3">{title}</h3>
                    {barData(obj).length ? (
                      <div className="space-y-2">
                        {barData(obj).map(({ name, value }) => {
                          const max = Math.max(1, ...barData(obj).map((x) => x.value));
                          return (
                            <div key={name}>
                              <div className="flex items-center justify-between text-[12px] mb-0.5">
                                <span className="capitalize text-muted-foreground">{name}</span>
                                <span className="tabular-nums text-foreground">{value}</span>
                              </div>
                              <div className="h-1.5 rounded-full bg-secondary/40 overflow-hidden">
                                <div className="h-full rounded-full bg-accent" style={{ width: `${(value / max) * 100}%` }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : <p className="text-xs text-muted-foreground">No data yet.</p>}
                  </CardContent>
                </Card>
              ))}
            </div>

            {/* Data-buyer leads */}
            <Card className="mt-4 bg-card/40 border-border/60">
              <CardContent className="p-5">
                <div className="flex items-center gap-2 mb-3"><Building2 className="w-4 h-4 text-accent" /><h2 className="text-sm font-display font-bold">Data access requests</h2><span className="text-[11px] text-muted-foreground">from /data</span></div>
                {leads.length ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-[12px]">
                      <thead className="text-muted-foreground text-left">
                        <tr className="border-b border-border/50">
                          <th className="py-2 pr-3 font-medium">Org</th><th className="py-2 pr-3 font-medium">Contact</th>
                          <th className="py-2 pr-3 font-medium">Plan</th><th className="py-2 pr-3 font-medium">Use case</th>
                          <th className="py-2 pr-3 font-medium">Status</th><th className="py-2 pr-3 font-medium">When</th>
                        </tr>
                      </thead>
                      <tbody>
                        {leads.map((l) => (
                          <tr key={l.id} className="border-b border-border/30 align-top">
                            <td className="py-2 pr-3 text-foreground font-medium">{l.org}</td>
                            <td className="py-2 pr-3 text-muted-foreground"><a href={`mailto:${l.email}`} className="hover:text-accent">{l.email}</a>{l.contact_name ? <div className="text-muted-foreground/70">{l.contact_name}</div> : null}</td>
                            <td className="py-2 pr-3"><span className="capitalize text-accent">{l.plan || '—'}</span></td>
                            <td className="py-2 pr-3 text-muted-foreground max-w-[280px]">{l.use_case || '—'}{l.cities?.length ? <div className="text-muted-foreground/70 mt-0.5">{l.cities.join(', ')}</div> : null}</td>
                            <td className="py-2 pr-3">
                              <select value={l.status} onChange={(e) => setLeadStatus(l.id, e.target.value)}
                                className="bg-card border border-border/60 rounded-md px-1.5 py-1 text-[12px] text-foreground outline-none capitalize">
                                {['new','contacted','closed'].map((s) => <option key={s} value={s}>{s}</option>)}
                              </select>
                            </td>
                            <td className="py-2 pr-3 text-muted-foreground whitespace-nowrap">{new Date(l.created_at).toLocaleDateString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : <p className="text-xs text-muted-foreground py-4 text-center">No requests yet.</p>}
              </CardContent>
            </Card>

            {/* Market API keys */}
            <Card className="mt-4 bg-card/40 border-border/60">
              <CardContent className="p-5">
                <div className="flex items-center gap-2 mb-1"><KeyRound className="w-4 h-4 text-accent" /><h2 className="text-sm font-display font-bold">Market API keys</h2><span className="text-[11px] text-muted-foreground">/functions/v1/data-api</span></div>
                <p className="text-[11px] text-muted-foreground mb-3">Report snapshots: <span className="text-foreground tabular-nums">{snapCount ?? '…'}</span> · auto-captured weekly (Mon 00:00 UTC) · served via <code className="text-accent">?history=N</code></p>

                {minted && (
                  <div className="mb-3 rounded-lg border border-accent/40 bg-accent/10 p-3">
                    <p className="text-[11px] text-muted-foreground mb-1">New key — copy it now, it won’t be shown again:</p>
                    <div className="flex items-center gap-2">
                      <code className="flex-1 text-[12px] font-mono-data text-foreground break-all">{minted}</code>
                      <Button size="sm" variant="outline" onClick={() => { navigator.clipboard?.writeText(minted); toast.success('Copied'); }}><Copy className="w-3.5 h-3.5" /></Button>
                      <Button size="sm" variant="ghost" onClick={() => setMinted(null)}>Done</Button>
                    </div>
                  </div>
                )}

                <div className="flex gap-2 mb-4">
                  <input value={newOrg} onChange={(e) => setNewOrg(e.target.value)} placeholder="Partner name (e.g. TAT)"
                    className="flex-1 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-[13px] text-foreground outline-none focus:border-accent" />
                  <Button size="sm" onClick={mintKey}><KeyRound className="w-4 h-4 mr-1.5" /> Mint key</Button>
                </div>

                {keys.length ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-[12px]">
                      <thead className="text-muted-foreground text-left">
                        <tr className="border-b border-border/50">
                          <th className="py-2 pr-3 font-medium">Partner</th><th className="py-2 pr-3 font-medium">Key</th>
                          <th className="py-2 pr-3 font-medium">Calls</th><th className="py-2 pr-3 font-medium">Last used</th>
                          <th className="py-2 pr-3 font-medium">Status</th><th className="py-2 font-medium"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {keys.map((k) => (
                          <tr key={k.id} className="border-b border-border/30">
                            <td className="py-2 pr-3 text-foreground font-medium">{k.org}</td>
                            <td className="py-2 pr-3 font-mono-data text-muted-foreground">{k.key_prefix}…</td>
                            <td className="py-2 pr-3 tabular-nums text-muted-foreground">{k.call_count}</td>
                            <td className="py-2 pr-3 text-muted-foreground whitespace-nowrap">{k.last_used_at ? new Date(k.last_used_at).toLocaleDateString() : '—'}</td>
                            <td className="py-2 pr-3"><span className={k.active ? 'text-emerald-400' : 'text-muted-foreground'}>{k.active ? 'active' : 'revoked'}</span></td>
                            <td className="py-2 text-right">{k.active && <Button size="icon" variant="ghost" onClick={() => revokeKey(k.id)}><Trash2 className="w-4 h-4 text-destructive" /></Button>}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : <p className="text-xs text-muted-foreground py-4 text-center">No keys yet. Mint one for a data partner.</p>}
              </CardContent>
            </Card>

            <p className="mt-5 text-[11px] text-muted-foreground/70">
              Generated {new Date(data.generated_at).toLocaleString()} · k-anonymity {data.k_anonymity} · No individual traveller is identifiable. Set a higher k in production before selling reports.
            </p>
          </>
        )}
      </div>
    </div>
  );
};

export default AdminMarket;
