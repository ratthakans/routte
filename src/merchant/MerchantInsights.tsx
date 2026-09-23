import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
// Perks are a Tag everywhere, matching the tab bar. Ticket is spoken for — the
// business landing uses it for the "activity" venue category.
import { Loader2, TrendingUp, Users, Tag, Eye, MousePointerClick, Footprints, Store, ChevronDown } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { getMyVenues, getVenueInsights, getHomeStats, type Venue, type VenueInsights, type HomeStats } from '@/lib/merchant';
import MerchantNav from './MerchantNav';

const WINDOWS = [7, 30, 90] as const;

const MerchantInsights = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [venues, setVenues] = useState<Venue[]>([]);
  const [venue, setVenue] = useState<Venue | null>(null);
  const [pickVenue, setPickVenue] = useState(false);
  const [days, setDays] = useState<number>(30);
  const [data, setData] = useState<VenueInsights | null>(null);
  const [home, setHome] = useState<HomeStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { navigate('/login', { replace: true }); return; }
      const vs = await getMyVenues(user.id);
      if (!vs.length) { navigate('/register', { replace: true }); return; }
      setVenues(vs);
      setVenue(vs[0]);
    })();
  }, [navigate]);

  const load = useCallback(async (v: Venue, d: number) => {
    setLoading(true); setErr(null);
    try {
      const [ins, hs] = await Promise.all([getVenueInsights(v.id, d), getHomeStats(v.id, d).catch(() => null)]);
      setData(ins);
      setHome(hs);
    }
    catch (e: any) { setErr(e?.message || t('merchant.insights.couldNotLoad')); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { if (venue) load(venue, days); }, [venue, days, load]);

  const f = data?.funnel;
  const peakMax = Math.max(1, ...(data?.peakHours.map((h) => h.n) || [1]));
  const trendMax = Math.max(1, ...(data?.redemptionDaily.map((x) => x.n) || [1]));

  return (
    <div className="min-h-screen bg-background safe-area-top pb-24">
      <div className="w-full max-w-[480px] mx-auto px-5">
        {/* Header */}
        <header className="pt-5">
          <h1 className="text-lg font-display font-bold text-foreground">{t('merchant.common.insights')}</h1>
          <p className="text-[10px] font-mono-data uppercase tracking-[0.22em] text-accent">{t('merchant.insights.venuePerformance')}</p>
        </header>

        {/* Venue selector */}
        <div className="mt-4 relative">
          <button
            onClick={() => venues.length > 1 && setPickVenue((v) => !v)}
            className="w-full rounded-2xl border border-border surface-2 p-3.5 flex items-center gap-3 text-left"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center shrink-0"><Store className="w-4.5 h-4.5" /></div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-display font-bold text-foreground truncate">{venue?.name || '…'}</p>
              {venue?.city && <p className="text-[11px] text-muted-foreground">{venue.city}</p>}
            </div>
            {venues.length > 1 && <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
          </button>
          {pickVenue && (
            <div className="absolute z-10 mt-2 left-0 right-0 rounded-2xl border border-border bg-card shadow-elevated overflow-hidden">
              {venues.map((v) => (
                <button key={v.id} onClick={() => { setVenue(v); setPickVenue(false); }}
                  className="w-full px-4 py-3 text-left text-sm text-foreground hover:bg-secondary/50 border-b border-border/50 last:border-0">
                  {v.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Window tabs */}
        <div className="mt-4 flex gap-2">
          {WINDOWS.map((d) => (
            <button key={d} onClick={() => setDays(d)}
              className={`flex-1 h-9 rounded-xl text-[12px] font-bold transition-colors ${
                days === d ? 'bg-gradient-accent text-accent-foreground' : 'surface-2 border border-border text-muted-foreground'
              }`}>
              {t('merchant.insights.days', { n: d })}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
        ) : err ? (
          <div className="mt-6 text-center py-10 rounded-2xl border border-dashed border-border">
            <p className="text-sm text-muted-foreground">{err}</p>
          </div>
        ) : data ? (
          <>
            {/* KPI cards */}
            <div className="mt-4 grid grid-cols-3 gap-2">
              <Kpi icon={<TrendingUp className="w-4 h-4" />} value={`฿${data.redemptions.baht_saved.toLocaleString()}`} label={t('merchant.insights.savedForMembers')} accent />
              <Kpi icon={<Tag className="w-4 h-4" />} value={String(data.redemptions.count)} label={t('merchant.insights.perksGiven')} />
              <Kpi icon={<Users className="w-4 h-4" />} value={String(data.redemptions.customers)} label={t('merchant.insights.customers')} />
            </div>

            {/* Discovery funnel */}
            <section className="mt-4 rounded-2xl border border-border surface-2 p-4">
              <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground mb-3">{t('merchant.insights.discoveryFunnel')}</h2>
              {/* merchant_home_stats counts both keys a venue is logged under;
                  the older funnel below only matched Google-sourced ones, so a
                  catalog venue read zero. It stays as the fallback until the
                  migration is applied. */}
              {home ? (
                <div className="space-y-2.5">
                  <FunnelRow icon={<Eye className="w-3.5 h-3.5" />} label={t('merchant.dashboard.stat.discovered')} n={home.discovered} base={home.discovered} />
                  <FunnelRow icon={<MousePointerClick className="w-3.5 h-3.5" />} label={t('merchant.dashboard.stat.added')} n={home.added} base={home.discovered} />
                  <FunnelRow icon={<Footprints className="w-3.5 h-3.5" />} label={t('merchant.dashboard.stat.arrived')} n={home.arrived} base={home.discovered} />
                  <p className="text-[10px] text-muted-foreground pt-1">{t('merchant.insights.savedCount', { n: home.saved })}</p>
                </div>
              ) : f?.matched ? (
                <div className="space-y-2.5">
                  <FunnelRow icon={<Eye className="w-3.5 h-3.5" />} label={t('merchant.insights.appearedInRoutes')} n={f.appeared ?? 0} base={f.appeared ?? 0} />
                  <FunnelRow icon={<MousePointerClick className="w-3.5 h-3.5" />} label={t('merchant.insights.chosen')} n={f.picked ?? 0} base={f.appeared ?? 0} />
                  <FunnelRow icon={<Footprints className="w-3.5 h-3.5" />} label={t('merchant.insights.visited')} n={f.visited ?? 0} base={f.appeared ?? 0} />
                  <p className="text-[10px] text-muted-foreground pt-1">
                    {(f.appeared ?? 0) > 0
                      ? t('merchant.insights.pickRate', { pct: Math.round(((f.picked ?? 0) / (f.appeared ?? 1)) * 100), skipped: f.skipped ?? 0 })
                      : t('merchant.insights.noRouteAppearances')}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {t('merchant.insights.linkVenue')}
                </p>
              )}
            </section>

            {/* Who found you — personas, only in groups of 3+ */}
            <section className="mt-3 rounded-2xl border border-border surface-2 p-4">
              <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground mb-3">{t('merchant.insights.whoFoundYou')}</h2>
              {home && home.travellers.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {home.travellers.map((p) => (
                    <span key={p.persona} className="h-8 px-3 rounded-full bg-coral-light text-accent text-[12px] font-semibold inline-flex items-center gap-1.5">
                      {p.persona} <span className="font-mono-data text-foreground/70">{p.n}</span>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">{t('merchant.insights.whoFoundYouEmpty')}</p>
              )}
            </section>

            {/* Peak hours */}
            <section className="mt-3 rounded-2xl border border-border surface-2 p-4">
              <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground mb-3">{t('merchant.insights.peakHours')}</h2>
              {data.peakHours.length ? (
                <div className="flex items-end gap-1 h-16">
                  {Array.from({ length: 24 }, (_, h) => {
                    const found = data.peakHours.find((x) => x.hour === h);
                    const n = found?.n ?? 0;
                    return (
                      <div key={h} className="flex-1 flex flex-col items-center gap-1" title={`${h}:00 — ${n}`}>
                        <div className={`w-full rounded-t ${n ? 'bg-gradient-accent' : 'bg-secondary/40'}`} style={{ height: `${(n / peakMax) * 100}%`, minHeight: n ? 3 : 2 }} />
                        {h % 6 === 0 && <span className="text-[7px] text-muted-foreground">{h}</span>}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">{t('merchant.insights.notEnoughActivity')}</p>
              )}
            </section>

            {/* Daily trend */}
            <section className="mt-3 rounded-2xl border border-border surface-2 p-4">
              <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground mb-3">{t('merchant.insights.redemptionsOverTime')}</h2>
              {data.redemptionDaily.length ? (
                <div className="flex items-end gap-0.5 h-16">
                  {data.redemptionDaily.map((x) => (
                    <div key={x.d} className="flex-1 flex flex-col items-center" title={`${x.d} — ${x.n} (฿${x.baht})`}>
                      <div className="w-full rounded-t bg-gradient-accent" style={{ height: `${(x.n / trendMax) * 100}%`, minHeight: x.n ? 3 : 0 }} />
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">{t('merchant.insights.noRedemptionsWindow')}</p>
              )}
            </section>

            <p className="mt-4 text-center text-[10px] text-muted-foreground/70">
              {t('merchant.insights.figuresNote')}
            </p>
          </>
        ) : null}
      </div>
      <MerchantNav />
    </div>
  );
};

const Kpi = ({ icon, value, label, accent }: { icon: React.ReactNode; value: string; label: string; accent?: boolean }) => (
  <div className="rounded-2xl border border-border surface-2 p-3">
    <div className={`w-7 h-7 rounded-lg flex items-center justify-center mb-2 ${accent ? 'bg-gradient-accent text-accent-foreground' : 'bg-secondary text-muted-foreground'}`}>{icon}</div>
    <p className={`text-lg font-display font-bold tabular-nums leading-none ${accent ? 'text-accent' : 'text-foreground'}`}>{value}</p>
    <p className="text-[9px] text-muted-foreground uppercase tracking-wider mt-1 leading-tight">{label}</p>
  </div>
);

const FunnelRow = ({ icon, label, n, base }: { icon: React.ReactNode; label: string; n: number; base: number }) => {
  const pct = base > 0 ? Math.round((n / base) * 100) : 0;
  return (
    <div>
      <div className="flex items-center justify-between text-[12px] mb-1">
        <span className="inline-flex items-center gap-1.5 text-muted-foreground">{icon} {label}</span>
        <span className="font-mono-data text-foreground tabular-nums">{n}</span>
      </div>
      <div className="h-2 rounded-full bg-secondary/50 overflow-hidden">
        <div className="h-full rounded-full bg-gradient-accent" style={{ width: `${Math.max(pct, n > 0 ? 4 : 0)}%` }} />
      </div>
    </div>
  );
};

export default MerchantInsights;
