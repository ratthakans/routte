import { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { QrCode, Store, Loader2, ChevronDown, PenLine, CloudOff, ChevronRight, Wallet, Settings, Radio, Ticket } from 'lucide-react';
import { toast } from 'sonner';
import {
  getVenueDeals, getTodayRedemptions, getPayState, flushQueue, queueSize,
  getHomeStats, getLiveUpdates, localizeValue,
  type Venue, type DealRow, type TodayRow, type PayState, type HomeStats, type LiveUpdate,
} from '@/lib/merchant';
import MerchantScan from './MerchantScan';
import ManualEntry from './ManualEntry';
import MerchantNav from './MerchantNav';
import CapacityCard from './CapacityCard';
import { useMyVenue } from './useMyVenue';
import { useOnResume } from './useOnResume';

const MerchantDashboard = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  // The selected branch is shared with every other tab (useMyVenue), so a
  // group that picks branch B here sees branch B in Insights and More too.
  const { venues, venue, setVenue, error: loadError, loading, retry } = useMyVenue();
  const [deals, setDeals] = useState<DealRow[]>([]);
  const [today, setToday] = useState<TodayRow[]>([]);
  const [stats, setStats] = useState<HomeStats | null>(null);
  const [statDays, setStatDays] = useState<1 | 7>(1);
  const [live, setLive] = useState<LiveUpdate[]>([]);
  const [scanning, setScanning] = useState(false);
  const [manual, setManual] = useState(false);
  const [pickVenue, setPickVenue] = useState(false);
  const [pending, setPending] = useState(0);
  const [payState, setPayState] = useState<PayState | null>(null);

  // The branch on screen right now. A refresh started for another branch (a
  // group switching A → B on a slow network) must not land its numbers — or
  // its commission rate, which the scanner shows as the fee — on B.
  const venueIdRef = useRef<string | null>(venue?.id ?? null);
  venueIdRef.current = venue?.id ?? null;

  const refresh = useCallback(async (v: Venue, days: 1 | 7 = 1) => {
    // On a flaky network keep whatever is on screen instead of blanking it.
    const [d, t, s, p, l] = await Promise.allSettled([
      getVenueDeals(v.id), getTodayRedemptions(v.id), getHomeStats(v.id, days), getPayState(v.id), getLiveUpdates(v.id),
    ]);
    const n = await queueSize();
    if (venueIdRef.current !== v.id) return;
    if (d.status === 'fulfilled') setDeals(d.value);
    if (t.status === 'fulfilled') setToday(t.value);
    if (s.status === 'fulfilled') setStats(s.value);
    if (l.status === 'fulfilled') setLive(l.value || []);
    // Feeds the scanner's fee breakdown. Left null on failure so the scanner
    // hides the split rather than showing the platform default as if it were
    // this venue's rate.
    if (p.status === 'fulfilled') setPayState(p.value);
    setPending(n);
  }, []);

  // A new branch starts blank rather than showing the previous branch's
  // figures (and fee) until its own arrive.
  const shownVenueRef = useRef<string | null>(null);
  useEffect(() => {
    if (!venue) return;
    if (shownVenueRef.current !== venue.id) {
      if (shownVenueRef.current !== null) {
        setDeals([]); setToday([]); setStats(null); setLive([]); setPayState(null);
      }
      shownVenueRef.current = venue.id;
    }
    refresh(venue, statDays);
  }, [venue, statDays, refresh]);

  // The sync below outlives a toggle of the Today/7-day switch; read the
  // current window from a ref so a late sync doesn't flip the numbers back.
  const statDaysRef = useRef(statDays);
  statDaysRef.current = statDays;

  // Sync any queued offline redemptions on load and when the network returns.
  useEffect(() => {
    if (!venue) return;
    const sync = async () => {
      const n = await flushQueue();
      if (n > 0) { toast.success(t('merchant.dashboard.synced', { count: n })); refresh(venue, statDaysRef.current); }
      else { const left = await queueSize(); if (venueIdRef.current === venue.id) setPending(left); }
    };
    sync();
    window.addEventListener('online', sync);
    return () => window.removeEventListener('online', sync);
  }, [venue, refresh]);

  // A terminal left on the counter shows yesterday's numbers when picked up.
  useOnResume(() => { if (venue) refresh(venue, statDaysRef.current); });

  const confirmedCount = today.filter((r) => r.status === 'confirmed').length;

  if (loadError) {
    return (
      <div className="min-h-screen bg-background safe-area-top flex flex-col items-center justify-center px-8 text-center">
        <CloudOff className="w-10 h-10 text-muted-foreground" />
        <p className="text-sm text-muted-foreground mt-3 max-w-xs">{t('merchant.dashboard.loadError')}</p>
        <button
          onClick={retry}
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
    <div className="min-h-screen bg-background safe-area-top pb-[calc(6rem+env(safe-area-inset-bottom))]">
      <div className="w-full max-w-[480px] mx-auto px-5">
        {/* Header — settings (payments, support, language, sign-out) behind the gear */}
        <header className="pt-5 flex items-start justify-between">
          <div>
            <span className="font-logo text-lg tracking-[0.2em] text-foreground">ROUTTE</span>
            <p className="text-xs font-mono-data uppercase tracking-[0.22em] text-accent mt-0.5">{t('merchant.common.merchant')}</p>
          </div>
          <button onClick={() => navigate('/more')} aria-label={t('merchant.more.settings')}
            className="w-11 h-11 rounded-full border border-border surface-2 flex items-center justify-center hover:border-accent/40">
            <Settings className="w-5 h-5 text-muted-foreground" />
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
              {venue.city && <p className="text-xs text-muted-foreground">{venue.city}</p>}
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
              <p className="text-xs text-muted-foreground mt-0.5">{t('merchant.dashboard.payoutBlockedSub')}</p>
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
          <button onClick={() => setManual(true)} className="inline-flex items-center gap-1.5 min-h-11 pr-3 text-sm font-semibold text-muted-foreground hover:text-foreground">
            <PenLine className="w-3.5 h-3.5" /> {t('merchant.common.recordWithoutScanning')}
          </button>
          {pending > 0 && (
            <span className="inline-flex items-center gap-1.5 text-xs text-amber-400">
              <CloudOff className="w-3.5 h-3.5" /> {t('merchant.dashboard.pendingSync', { count: pending })}
            </span>
          )}
        </div>

        {/* Route Pass — passes expected today and redemptions as they land */}
        <button onClick={() => navigate('/pass')} className="mt-3 w-full p-3.5 rounded-2xl border border-border surface-2 flex items-center gap-3 text-left active:scale-[0.99] transition-transform">
          <Ticket className="w-5 h-5 text-accent shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-bold text-foreground">{t('merchant.pass.title')}</p>
            <p className="text-[11px] text-muted-foreground">{t('merchant.pass.homeSub')}</p>
          </div>
          <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
        </button>

        {/* What Routte did for this venue — discovered, added, arrived, saved */}
        <section className="mt-4 rounded-2xl border border-border surface-2 p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground">{t('merchant.dashboard.routteForYou')}</h2>
            <div className="flex items-center gap-1 p-0.5 rounded-full border border-border">
              {([1, 7] as const).map((d) => (
                <button key={d} onClick={() => setStatDays(d)}
                  className={`px-3 h-11 rounded-full text-xs font-bold ${statDays === d ? 'bg-gradient-accent text-accent-foreground' : 'text-muted-foreground'}`}>
                  {d === 1 ? t('merchant.common.today') : t('merchant.dashboard.sevenDays')}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {(['discovered', 'added', 'arrived', 'saved'] as const).map((k) => (
              <div key={k} className="text-center">
                <p className={`text-2xl font-display font-bold tabular-nums ${k === 'arrived' ? 'text-accent' : 'text-foreground'}`}>{stats ? stats[k].toLocaleString() : '—'}</p>
                <p className="text-xs text-muted-foreground leading-tight mt-0.5">{t(`merchant.dashboard.stat.${k}`)}</p>
              </div>
            ))}
          </div>
          <button onClick={() => navigate('/insights')} className="mt-1 w-full min-h-11 inline-flex items-center justify-center gap-1 text-xs font-bold text-accent">
            {t('merchant.dashboard.whoFoundYou')} <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </section>

        {/* Live now — what travellers are being told about this venue */}
        <button onClick={() => navigate('/update')}
          className="mt-3 w-full rounded-2xl border border-border surface-2 p-3.5 flex items-center gap-3 text-left hover:border-accent/40 transition-colors">
          <Radio className={`w-5 h-5 shrink-0 ${live.length ? 'text-accent' : 'text-muted-foreground'}`} />
          <span className="flex-1 min-w-0 text-[13px] text-foreground truncate">
            {live.length
              ? live.map((u) => t(`live.${u.kind}`)).join(' · ')
              : t('merchant.dashboard.nothingLive')}
          </span>
          <span className="text-xs font-bold text-accent shrink-0">{t('merchant.nav.update')}</span>
        </button>

        {/* How many Routte guests today — the venue's own call, free */}
        {venue && <CapacityCard poiId={venue.id} />}

        {/* Today */}
        <section className="mt-6">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-xs font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground">{t('merchant.common.today')}</h2>
            <span className="text-xs text-muted-foreground font-mono-data">{t('merchant.dashboard.confirmedTotal', { confirmed: confirmedCount, total: today.length })}</span>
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
                    <p className="text-sm text-foreground">{localizeValue(r.value_desc) || t('merchant.dashboard.perk')}</p>
                    <p className="text-xs text-muted-foreground font-mono-data">
                      {new Date(r.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      {r.amount ? ` · ฿${r.amount}` : ''}
                    </p>
                  </div>
                  <span className={`text-xs font-mono-data uppercase tracking-wider px-2 py-0.5 rounded-full ${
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
        <MerchantScan venue={venue} commissionPct={payState?.commissionPct} onClose={() => setScanning(false)} onRecorded={() => refresh(venue, statDays)} />
      )}
      {manual && (
        <ManualEntry venue={venue} deals={deals} onClose={() => setManual(false)} onRecorded={() => refresh(venue, statDays)} />
      )}
      <MerchantNav />
    </div>
  );
};

export default MerchantDashboard;
