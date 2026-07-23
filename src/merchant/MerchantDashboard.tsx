import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { QrCode, Store, Loader2, ChevronDown, PenLine, CloudOff, ChevronRight, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import {
  getMyVenues, getVenueDeals, getTodayRedemptions, getVenueStats, getPayState, flushQueue, queueSize,
  type Venue, type DealRow, type TodayRow, type VenueStats, type PayState,
} from '@/lib/merchant';
import MerchantScan from './MerchantScan';
import ManualEntry from './ManualEntry';
import MerchantNav from './MerchantNav';

const MerchantDashboard = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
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
  const [loadError, setLoadError] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const [payState, setPayState] = useState<PayState | null>(null);

  // Returning from a successful Stripe package checkout (promote lives on the More tab).
  useEffect(() => {
    if (window.location.hash.includes('boosted=1') || window.location.search.includes('boosted=1')) {
      toast.success(t('merchant.dashboard.packageActive'));
    }
  }, []);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { navigate('/login', { replace: true }); return; }
      try {
        // Only a SUCCESSFUL empty result means "no venues" — a network failure
        // must not bounce an existing merchant to /register.
        const vs = await getMyVenues(user.id);
        if (!vs.length) { navigate('/register', { replace: true }); return; }
        setVenues(vs);
        setVenue(vs[0]);
      } catch {
        setLoadError(true);
      }
      setLoading(false);
    })();
  }, [navigate, retryTick]);

  const refresh = useCallback(async (v: Venue) => {
    // On a flaky network keep whatever is on screen instead of blanking it.
    const [d, t, s, p] = await Promise.allSettled([
      getVenueDeals(v.id), getTodayRedemptions(v.id), getVenueStats(v.id, 7), getPayState(v.id),
    ]);
    if (d.status === 'fulfilled') setDeals(d.value);
    if (t.status === 'fulfilled') setToday(t.value);
    if (s.status === 'fulfilled') setStats(s.value);
    // Feeds the scanner's fee breakdown. Left null on failure so the scanner
    // hides the split rather than showing the platform default as if it were
    // this venue's rate.
    if (p.status === 'fulfilled') setPayState(p.value);
    setPending(queueSize());
  }, []);

  useEffect(() => { if (venue) refresh(venue); }, [venue, refresh]);

  // Sync any queued offline redemptions on load and when the network returns.
  useEffect(() => {
    if (!venue) return;
    const sync = async () => {
      const n = await flushQueue();
      if (n > 0) { toast.success(t('merchant.dashboard.synced', { count: n })); refresh(venue); }
      else setPending(queueSize());
    };
    sync();
    window.addEventListener('online', sync);
    return () => window.removeEventListener('online', sync);
  }, [venue, refresh]);

  const confirmedCount = today.filter((r) => r.status === 'confirmed').length;

  if (loadError) {
    return (
      <div className="min-h-screen bg-background safe-area-top flex flex-col items-center justify-center px-8 text-center">
        <CloudOff className="w-10 h-10 text-muted-foreground" />
        <p className="text-sm text-muted-foreground mt-3 max-w-xs">{t('merchant.dashboard.loadError')}</p>
        <button
          onClick={() => { setLoadError(false); setLoading(true); setRetryTick((n) => n + 1); }}
          className="mt-5 px-6 h-11 rounded-xl bg-gradient-accent text-accent-foreground font-bold text-sm"
        >
          {t('merchant.dashboard.retry')}
        </button>
      </div>
    );
  }

  if (loading || !venue) {
    return <div className="min-h-screen bg-background safe-area-top flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;
  }

  return (
    <div className="min-h-screen bg-background safe-area-top pb-24">
      <div className="w-full max-w-[480px] mx-auto px-5">
        {/* Header — sign-out lives on the More tab */}
        <header className="pt-5">
          <span className="font-logo text-lg tracking-[0.2em] text-foreground">ROUTTE</span>
          <p className="text-[10px] font-mono-data uppercase tracking-[0.22em] text-accent mt-0.5">{t('merchant.common.merchant')}</p>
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

        {/* Charging works before Stripe onboarding by design — the money sits in
            the platform balance. So a venue can take real payments for weeks
            with nothing telling them they cannot be paid out. Cera Coffee is in
            exactly that state with ฿85 stranded, which is why this is loud and
            on the home screen rather than a small button two tabs away. */}
        {payState && !payState.payoutsEnabled && (
          <button
            onClick={() => navigate('/more')}
            className="mt-4 w-full rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 flex items-center gap-3 text-left"
          >
            <Wallet className="w-5 h-5 text-amber-500 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-bold text-foreground">
                {payState.pendingNet > 0
                  ? t('merchant.dashboard.payoutBlockedWithMoney', { amount: payState.pendingNet.toLocaleString() })
                  : t('merchant.dashboard.payoutBlocked')}
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">{t('merchant.dashboard.payoutBlockedSub')}</p>
            </div>
            <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
          </button>
        )}

        {/* Scan CTA */}
        <button
          onClick={() => setScanning(true)}
          className="mt-4 w-full h-16 rounded-2xl bg-gradient-accent text-accent-foreground font-bold shadow-lg shadow-accent/25 active:scale-[0.98] transition-transform flex items-center justify-center gap-2.5"
        >
          <QrCode className="w-6 h-6" /> {t('merchant.dashboard.scanPassport')}
        </button>

        {/* Manual fallback + offline queue indicator */}
        <div className="mt-2 flex items-center justify-between">
          <button onClick={() => setManual(true)} className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-muted-foreground hover:text-foreground">
            <PenLine className="w-3.5 h-3.5" /> {t('merchant.common.recordWithoutScanning')}
          </button>
          {pending > 0 && (
            <span className="inline-flex items-center gap-1.5 text-[11px] text-amber-400">
              <CloudOff className="w-3.5 h-3.5" /> {t('merchant.dashboard.pendingSync', { count: pending })}
            </span>
          )}
        </div>

        {/* This week — compact; full breakdown lives on the Insights tab */}
        {stats && (
          <button onClick={() => navigate('/insights')} className="mt-4 w-full rounded-2xl border border-border surface-2 p-4 flex items-center justify-between hover:border-accent/40 transition-colors">
            <div className="flex gap-7 text-left">
              <div><p className="text-xl font-display font-bold text-foreground tabular-nums">{stats.confirmed}</p><p className="text-[10px] text-muted-foreground uppercase tracking-wider">{t('merchant.dashboard.perks7d')}</p></div>
              <div><p className="text-xl font-display font-bold text-accent tabular-nums">฿{stats.saved.toLocaleString()}</p><p className="text-[10px] text-muted-foreground uppercase tracking-wider">{t('merchant.dashboard.saved')}</p></div>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-accent">{t('merchant.common.insights')} <ChevronRight className="w-3.5 h-3.5" /></span>
          </button>
        )}

        {/* Today */}
        <section className="mt-6">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground">{t('merchant.common.today')}</h2>
            <span className="text-[11px] text-muted-foreground font-mono-data">{t('merchant.dashboard.confirmedTotal', { confirmed: confirmedCount, total: today.length })}</span>
          </div>
          {today.length === 0 ? (
            <div className="text-center py-6 rounded-2xl border border-dashed border-border">
              <p className="text-xs text-muted-foreground">{t('merchant.dashboard.noRedemptions')}</p>
            </div>
          ) : (
            <div className="space-y-2">
              {today.map((r) => (
                <div key={r.id} className="rounded-xl border border-border bg-card px-3 py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm text-foreground">{r.value_desc || t('merchant.dashboard.perk')}</p>
                    <p className="text-[10px] text-muted-foreground font-mono-data">
                      {new Date(r.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      {r.amount ? ` · ฿${r.amount}` : ''}
                    </p>
                  </div>
                  <span className={`text-[10px] font-mono-data uppercase tracking-wider px-2 py-0.5 rounded-full ${
                    r.status === 'confirmed' ? 'text-emerald-400 bg-emerald-500/10'
                    : r.status === 'verified' ? 'text-amber-400 bg-amber-500/10'
                    : 'text-muted-foreground bg-secondary'
                  }`}>{t('merchant.status.' + r.status, r.status)}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {scanning && (
        <MerchantScan venue={venue} commissionPct={payState?.commissionPct} onClose={() => setScanning(false)} onRecorded={() => refresh(venue)} />
      )}
      {manual && (
        <ManualEntry venue={venue} deals={deals} onClose={() => setManual(false)} onRecorded={() => refresh(venue)} />
      )}
      <MerchantNav />
    </div>
  );
};

export default MerchantDashboard;
