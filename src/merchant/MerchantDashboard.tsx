import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { QrCode, LogOut, Store, Loader2, ChevronDown, Tag, PenLine, CloudOff, Users, ChevronRight } from 'lucide-react';
import { getMyAdminCommunities } from '@/lib/communityAdmin';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import {
  getMyVenues, getVenueDeals, getTodayRedemptions, getVenueStats, flushQueue, queueSize,
  type Venue, type DealRow, type TodayRow, type VenueStats,
} from '@/lib/merchant';
import MerchantScan from './MerchantScan';
import ManualEntry from './ManualEntry';

const MerchantDashboard = () => {
  const navigate = useNavigate();
  const [venues, setVenues] = useState<Venue[]>([]);
  const [venue, setVenue] = useState<Venue | null>(null);
  const [deals, setDeals] = useState<DealRow[]>([]);
  const [today, setToday] = useState<TodayRow[]>([]);
  const [stats, setStats] = useState<VenueStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [manual, setManual] = useState(false);
  const [pickVenue, setPickVenue] = useState(false);
  const [pending, setPending] = useState(0);
  const [isCommAdmin, setIsCommAdmin] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { navigate('/login', { replace: true }); return; }
      const vs = await getMyVenues(user.id);
      if (!vs.length) { navigate('/register', { replace: true }); return; }
      setVenues(vs);
      setVenue(vs[0]);
      getMyAdminCommunities(user.id).then((cs) => setIsCommAdmin(cs.length > 0)).catch(() => {});
      setLoading(false);
    })();
  }, [navigate]);

  const refresh = useCallback(async (v: Venue) => {
    const [d, t, s] = await Promise.all([
      getVenueDeals(v.id), getTodayRedemptions(v.id), getVenueStats(v.id, 7),
    ]);
    setDeals(d);
    setToday(t);
    setStats(s);
    setPending(queueSize());
  }, []);

  useEffect(() => { if (venue) refresh(venue); }, [venue, refresh]);

  // Sync any queued offline redemptions on load and when the network returns.
  useEffect(() => {
    if (!venue) return;
    const sync = async () => {
      const n = await flushQueue();
      if (n > 0) { toast.success(`Synced ${n} offline redemption${n > 1 ? 's' : ''}`); refresh(venue); }
      else setPending(queueSize());
    };
    sync();
    window.addEventListener('online', sync);
    return () => window.removeEventListener('online', sync);
  }, [venue, refresh]);

  const confirmedCount = today.filter((r) => r.status === 'confirmed').length;

  const logout = async () => { await supabase.auth.signOut(); navigate('/login', { replace: true }); };

  if (loading || !venue) {
    return <div className="min-h-screen bg-background flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;
  }

  return (
    <div className="min-h-screen bg-background pb-10">
      <div className="w-full max-w-lg mx-auto px-5">
        {/* Header */}
        <header className="flex items-center justify-between pt-5">
          <div>
            <span className="font-logo text-lg tracking-[0.2em] text-foreground">ROUTTE</span>
            <p className="text-[10px] font-mono-data uppercase tracking-[0.22em] text-accent mt-0.5">Merchant</p>
          </div>
          <button onClick={logout} className="w-9 h-9 flex items-center justify-center text-muted-foreground hover:text-destructive transition-colors" aria-label="Sign out">
            <LogOut className="w-[18px] h-[18px]" />
          </button>
        </header>

        {/* Venue selector */}
        <div className="mt-5 relative">
          <button
            onClick={() => venues.length > 1 && setPickVenue((v) => !v)}
            className="w-full rounded-2xl border border-border surface-2 p-4 flex items-center gap-3 text-left"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-display font-bold text-foreground truncate">{venue.name}</p>
              {venue.city && <p className="text-[11px] text-muted-foreground">{venue.city}</p>}
            </div>
            {venues.length > 1 && <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
          </button>
          {pickVenue && (
            <div className="absolute z-10 mt-2 left-0 right-0 rounded-2xl border border-border bg-card shadow-elevated overflow-hidden">
              {venues.map((v) => (
                <button
                  key={v.id}
                  onClick={() => { setVenue(v); setPickVenue(false); }}
                  className="w-full px-4 py-3 text-left text-sm text-foreground hover:bg-secondary/50 border-b border-border/50 last:border-0"
                >
                  {v.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Scan CTA */}
        <button
          onClick={() => setScanning(true)}
          className="mt-4 w-full h-16 rounded-2xl bg-gradient-accent text-accent-foreground font-bold shadow-lg shadow-accent/25 active:scale-[0.98] transition-transform flex items-center justify-center gap-2.5"
        >
          <QrCode className="w-6 h-6" /> Scan member passport
        </button>

        {/* Manual fallback + offline queue indicator */}
        <div className="mt-2 flex items-center justify-between">
          <button onClick={() => setManual(true)} className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-muted-foreground hover:text-foreground">
            <PenLine className="w-3.5 h-3.5" /> Record without scanning
          </button>
          {pending > 0 && (
            <span className="inline-flex items-center gap-1.5 text-[11px] text-amber-400">
              <CloudOff className="w-3.5 h-3.5" /> {pending} pending sync
            </span>
          )}
        </div>

        {/* This week ROI */}
        {stats && (
          <section className="mt-4 rounded-2xl border border-border surface-2 p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground">This week</h2>
              <span className="text-[10px] font-mono-data text-muted-foreground">7 days</span>
            </div>
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-2xl font-display font-bold text-foreground tabular-nums">{stats.confirmed}</p>
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider">perks given</p>
              </div>
              <div className="text-right">
                <p className="text-2xl font-display font-bold text-accent tabular-nums">฿{stats.saved.toLocaleString()}</p>
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider">saved for members</p>
              </div>
            </div>
            {/* 7-day bars */}
            <div className="flex items-end gap-1.5 h-12 mt-3">
              {(() => {
                const max = Math.max(1, ...stats.daily.map((x) => x.c));
                return stats.daily.map((x) => (
                  <div key={x.d} className="flex-1 flex flex-col items-center gap-1">
                    <div className="w-full rounded-t bg-gradient-accent" style={{ height: `${(x.c / max) * 100}%`, minHeight: x.c ? 3 : 0 }} />
                    <span className="text-[8px] text-muted-foreground">{new Date(x.d).toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
                  </div>
                ));
              })()}
            </div>
          </section>
        )}

        {/* Community admin entry */}
        {isCommAdmin && (
          <button onClick={() => navigate('/community')} className="mt-3 w-full rounded-2xl border border-border surface-2 p-4 flex items-center gap-3 hover:border-accent/40 transition-colors text-left">
            <div className="w-10 h-10 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center shrink-0"><Users className="w-5 h-5" /></div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-display font-bold text-foreground">Manage community</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">Create events & see your members.</p>
            </div>
            <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
          </button>
        )}

        {/* Perks quick-view */}
        <section className="mt-6">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground">
              Perks at this venue
            </h2>
            <button onClick={() => navigate('/deals')} className="inline-flex items-center gap-1 text-[11px] font-bold text-accent">
              <Tag className="w-3 h-3" /> Manage
            </button>
          </div>
          {deals.length === 0 ? (
            <div className="text-center py-6 rounded-2xl border border-dashed border-border">
              <p className="text-xs text-muted-foreground">No published perks yet. Create one in the partner portal.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {deals.map((d) => (
                <div key={d.id} className="rounded-2xl border border-border bg-card p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-display font-semibold text-foreground">{d.title || 'Member perk'}</p>
                    <span className="px-2.5 py-1 rounded-full bg-coral-light text-accent text-[11px] font-bold whitespace-nowrap">{d.value_desc}</span>
                  </div>
                  {d.overrides.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {d.overrides.map((o, i) => (
                        <span key={i} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full surface-2 border border-border text-[10px] text-muted-foreground">
                          <span>{o.icon}</span> {o.value_desc}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Today */}
        <section className="mt-6">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground">Today</h2>
            <span className="text-[11px] text-muted-foreground font-mono-data">{confirmedCount} confirmed · {today.length} total</span>
          </div>
          {today.length === 0 ? (
            <div className="text-center py-6 rounded-2xl border border-dashed border-border">
              <p className="text-xs text-muted-foreground">No redemptions yet today.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {today.map((r) => (
                <div key={r.id} className="rounded-xl border border-border bg-card px-3 py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm text-foreground">{r.value_desc || 'perk'}</p>
                    <p className="text-[10px] text-muted-foreground font-mono-data">
                      {new Date(r.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      {r.amount ? ` · ฿${r.amount}` : ''}
                    </p>
                  </div>
                  <span className={`text-[10px] font-mono-data uppercase tracking-wider px-2 py-0.5 rounded-full ${
                    r.status === 'confirmed' ? 'text-emerald-400 bg-emerald-500/10'
                    : r.status === 'verified' ? 'text-amber-400 bg-amber-500/10'
                    : 'text-muted-foreground bg-secondary'
                  }`}>{r.status}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {scanning && (
        <MerchantScan venue={venue} onClose={() => setScanning(false)} onRecorded={() => refresh(venue)} />
      )}
      {manual && (
        <ManualEntry venue={venue} deals={deals} onClose={() => setManual(false)} onRecorded={() => refresh(venue)} />
      )}
    </div>
  );
};

export default MerchantDashboard;
