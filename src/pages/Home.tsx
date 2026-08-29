import { motion, AnimatePresence } from 'framer-motion';
import { useState, lazy, Suspense } from 'react';
import { MapPin, X, Search, ArrowRight, ChevronRight, Bell, Compass, Loader2, Crosshair, Play, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import heroHomeNew from '@/assets/hero-home-new.webp';
import { useRouteStore, autoDaypart } from '@/stores/useRouteStore';
import { supabase } from '@/integrations/supabase/client';
import { allRoutes } from '@/data/mockData';


// Below-the-fold discovery rails — lazy so the hero + Create CTA paint first
// and these hydrate (and fire their own fetches) after, not before.
const SmartSuggestions = lazy(() => import('@/components/SmartSuggestions'));
const TrendingRail = lazy(() => import('@/components/TrendingRail'));
const CommunityRail = lazy(() => import('@/components/CommunityRail'));
const OnboardingTour = lazy(() => import('@/components/OnboardingTour'));
import PerksRail from '@/components/PerksRail';
import { useAutoLocation } from '@/hooks/useAutoLocation';
import { useRoutesTodayCount } from '@/hooks/useRoutesTodayCount';
import { useIdlePrefetch } from '@/hooks/useIdlePrefetch';

const popularLocations = [
  'Lampang, Thailand', 'Chiang Mai, Thailand', 'Bangkok, Thailand',
  'Phuket, Thailand', 'Krabi, Thailand', 'Pai, Thailand', 'Ayutthaya, Thailand',
  'Udon Thani, Thailand',
];

const Home = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const {
    lastLocation, setLastLocation, currentRoute, savedRoutes,
    transport, interests, mood, energy, notifications, setCurrentRoute,
  } = useRouteStore();
  useAutoLocation();
  const routesToday = useRoutesTodayCount();
  // Warm up likely next-screen modules while idle.
  useIdlePrefetch([
    () => import('@/pages/Generating'),
    () => import('@/pages/Preferences'),
    () => import('@/pages/Notifications'),
  ]);
  const unread = notifications.filter((n) => !n.read).length;
  const [showLocationDialog, setShowLocationDialog] = useState(false);
  const [locationSearch, setLocationSearch] = useState('');
  const [locating, setLocating] = useState(false);

  const isFirstTime = !currentRoute && savedRoutes.length === 0;
  const tryDemo = () => {
    const demo = allRoutes.find((r) => r.city.toLowerCase().startsWith(lastLocation.split(',')[0].toLowerCase().slice(0, 4))) || allRoutes[0];
    setCurrentRoute(demo);
    navigate('/route');
  };

  const useMyLocation = () => {
    if (!('geolocation' in navigator)) {
      toast.error(t('home.gpsNotSupported'));
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { data, error } = await supabase.functions.invoke('reverse-geocode', {
            body: { lat: pos.coords.latitude, lng: pos.coords.longitude },
          });
          if (error || !data?.label) throw new Error('lookup failed');
          setLastLocation(data.label);
          toast.success(`📍 ${data.label}`);
          setShowLocationDialog(false);
        } catch {
          toast.error(t('home.couldNotDetect'));
        } finally {
          setLocating(false);
        }
      },
      (err) => {
        setLocating(false);
        toast.error(err.code === 1 ? t('home.permissionDenied') : t('home.gpsFailed'));
      },

      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  };

  const filteredLocations = popularLocations.filter((l) =>
    l.toLowerCase().includes(locationSearch.toLowerCase()),
  );

  // Multi-day: 1 = classic single day; 2-3 starts a lazy day-by-day trip
  // (Day 1 now, later days generated on demand with story continuity).
  const [tripDays, setTripDays] = useState(1);
  const handlePlan = () => {
    const { startTrip, clearTrip } = useRouteStore.getState();
    if (tripDays > 1) startTrip(lastLocation, tripDays);
    else clearTrip();
    navigate('/generating', {
      state: {
        location: lastLocation, transport, interests, mood, energy, daypart: autoDaypart(),
        totalDays: tripDays, dayIndex: 0,
      },
    });
  };

  const handleSelectLocation = (loc: string) => {
    setLastLocation(loc);
    setShowLocationDialog(false);
  };

  // SavedRoute carries totalDistance as a display string ("8.0 km") — there is no
  // distance_km field on it or in saved_routes, so the old read was undefined on
  // every row and this counter was pinned at 0 km no matter how many trips existed.
  const totalKm = savedRoutes.reduce((acc: number, r: any) => acc + (parseFloat(r.totalDistance) || 0), 0);
  const hasStats = savedRoutes.length > 0;
  const cityShort = lastLocation.split(',')[0];

  return (
    <div className="min-h-screen flex flex-col bg-background pb-24 md:pb-24">
      <div className="w-full max-w-4xl md:max-w-5xl lg:max-w-6xl mx-auto md:px-8 flex flex-col flex-1">
      {/* Header — quiet, editorial */}
      <header className="flex items-center justify-between px-5 pt-4 shrink-0">
        <div>
          <span className="text-lg font-logo text-foreground">ROUTTE</span>
          <p className="text-[10px] text-muted-foreground tracking-wider flex items-center gap-1.5 mt-0.5">
            <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
            <span className="text-accent font-medium">{t('home.spatialAi')}</span>
            <span>· today's story, tailored for you</span>
          </p>
        </div>
        <div className="flex items-center gap-0.5">
          <button
            onClick={() => navigate('/concierge')}
            className="h-8 px-2.5 rounded-full border border-accent/40 bg-accent/10 text-accent flex items-center gap-1.5 text-[11px] font-bold hover:bg-accent/20 transition-colors"
            aria-label="Ask ORIONS VÆST"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {t('home.askConcierge')}
          </button>
          <button
            onClick={() => navigate('/notifications')}
            className="relative w-9 h-9 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
            aria-label={t('nav.notifications')}
          >
            <Bell className="w-[18px] h-[18px]" />
            {unread > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-accent ring-2 ring-background" />
            )}
          </button>
        </div>

      </header>

      {/* Resume strip (only when active route exists) */}
      {currentRoute && (
        <motion.button
          initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
          onClick={() => navigate('/route')}
          className="mx-5 mt-3 flex items-center gap-3 px-3 py-2 rounded-xl border border-accent/30 bg-coral-light text-left hover:border-accent/60 transition-colors shrink-0"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
          <span className="text-[11px] font-mono-data uppercase tracking-wider text-accent">{t('home.resume')}</span>
          <span className="text-xs font-medium text-foreground truncate flex-1">{currentRoute.name}</span>

          <ArrowRight className="w-3.5 h-3.5 text-accent" />
        </motion.button>
      )}

      <div className="flex-1 flex flex-col">
        {/* HERO — tappable, editorial, ~55% viewport */}
        <button
          onClick={handlePlan}
          className="relative mx-5 mt-4 rounded-3xl overflow-hidden shrink-0 text-left shadow-elevated group"
          style={{ height: 'min(58vh, 460px)' }}
        >
          <img src={heroHomeNew} alt="" className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.02]" {...({ fetchpriority: 'high' } as any)} decoding="async" />
          {/* Stronger gradient for legibility */}
          <div className="absolute inset-0 bg-gradient-to-t from-background via-background/70 to-background/10" />
          <div className="absolute inset-0 noise" />

          {/* Top meta row */}
          <div className="absolute top-4 left-4 right-4 flex items-center justify-between">
            <span
              role="button"
              tabIndex={0}
              aria-label={t('home.changeLocation', { loc: lastLocation })}
              onClick={(e) => { e.stopPropagation(); setShowLocationDialog(true); setLocationSearch(''); }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  e.stopPropagation();
                  setShowLocationDialog(true);
                  setLocationSearch('');
                }
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full glass-strong text-foreground text-[11px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <MapPin className="w-3 h-3 text-accent" />
              {lastLocation}
              <ChevronRight className="w-3 h-3 opacity-60" />
            </span>

            {routesToday != null && routesToday > 0 ? (
              <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-background/40 backdrop-blur-md border border-border/40 text-[10px] font-mono-data text-foreground/90">
                <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
                <span className="font-bold text-foreground">{routesToday}</span> {t('home.livedToday', { defaultValue: 'lived today' })}
              </span>
            ) : hasStats ? (
              <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-background/40 backdrop-blur-md border border-border/40 text-[10px] font-mono-data text-foreground/90">
                <span className="font-bold text-foreground">{savedRoutes.length}</span> {t('common.trips')}
                <span className="opacity-50">·</span>
                <span className="font-bold text-foreground">{totalKm.toFixed(0)}</span>km
              </span>
            ) : null}

          </div>

          {/* Headline block */}
          <div className="absolute bottom-5 left-5 right-5">
            <p className="text-[10px] text-accent uppercase tracking-[0.24em] font-bold mb-2">
              {cityShort} · {t('common.today')}
            </p>
            <h1 className="font-display font-bold text-foreground tracking-tight leading-[0.95] text-[40px]">
              {t('home.where')}
            </h1>
            <h1 className="font-serif-editorial italic text-foreground leading-[0.95] text-[44px] -mt-0.5">
              {t('home.weGo')}
            </h1>

            <div className="mt-4 inline-flex items-center gap-2 px-4 h-11 rounded-full bg-gradient-accent text-accent-foreground font-bold text-sm glow-accent">
              <Compass className="w-4 h-4" />
              {t('home.createRoutte')}
              <ArrowRight className="w-4 h-4" />
            </div>

            {/* Trip length — chips inside the hero button, so they stop propagation */}
            <div className="mt-3 flex items-center gap-1.5">
              {[1, 2, 3].map((d) => (
                <span
                  key={d}
                  role="button"
                  tabIndex={0}
                  onClick={(e) => { e.stopPropagation(); setTripDays(d); }}
                  className={`px-3 h-8 inline-flex items-center rounded-full text-[11px] font-bold transition-colors ${
                    tripDays === d
                      ? 'bg-gradient-accent text-accent-foreground'
                      : 'glass-strong text-foreground/80'
                  }`}
                >
                  {d} {d === 1 ? 'day' : 'days'}
                </span>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">
              {t('home.subtitle')}
            </p>

          </div>
        </button>

        {/* Below-the-fold discovery — deferred so first paint is just the hero.
            A crafted shimmer stands in while the rails hydrate (never a blank box). */}
        <Suspense fallback={
          <div className="px-5 pt-6 space-y-3" aria-hidden>
            <div className="h-3 w-36 rounded skeleton" />
            <div className="flex gap-3 overflow-hidden">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="w-40 shrink-0 rounded-2xl border border-border overflow-hidden">
                  <div className="h-24 skeleton" />
                  <div className="p-2.5 space-y-2">
                    <div className="h-3 w-3/4 rounded skeleton" />
                    <div className="h-2 w-1/2 rounded skeleton" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        }>
          <PerksRail city={lastLocation} />
          <section className="px-5 pt-5 pb-1">
            <SmartSuggestions />
          </section>
          <TrendingRail />
          <CommunityRail />
        </Suspense>

        {/* Secondary action — never empty */}
        <div className="px-5 pb-4 mt-auto space-y-3">
          {isFirstTime && (
            <motion.button
              initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}
              onClick={tryDemo}
              className="w-full flex items-center gap-3 p-3 rounded-2xl border border-accent/30 bg-coral-light hover:border-accent/60 transition-colors text-left"
            >
              <span className="w-9 h-9 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center shadow-md shadow-accent/30 shrink-0">
                <Play className="w-4 h-4 fill-current" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-[10px] font-mono-data uppercase tracking-wider text-accent font-bold">{t('home.firstTime') ?? 'First time?'}</span>
                <span className="block text-xs font-medium text-foreground truncate">{t('home.trySampleRoute') ?? 'Tour a sample ROUTTE — no setup'}</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-accent shrink-0" />
            </motion.button>
          )}
          <button
            onClick={() => navigate('/explore')}
            className="w-full flex items-center justify-center gap-2 text-[11px] font-mono-data uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors"
          >
            {t('home.browseCity', { city: cityShort })} <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </div>
      </div>


      {/* Location dialog */}
      <AnimatePresence>
        {showLocationDialog && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-foreground/40 backdrop-blur-sm flex items-end md:items-center justify-center"
            onClick={() => setShowLocationDialog(false)}
          >
            <motion.div
              initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
              transition={{ type: 'tween', duration: 0.25 }}
              className="w-full max-w-lg md:max-w-xl bg-card rounded-t-3xl md:rounded-3xl md:my-8 p-5 space-y-4 max-h-[80vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-center"><div className="w-10 h-1 rounded-full bg-border" /></div>
              <div className="flex items-center justify-between">
                <span className="text-sm font-display font-bold text-foreground">{t('home.chooseLocation')}</span>
                <button onClick={() => setShowLocationDialog(false)} aria-label={t('common.close')}><X className="w-4 h-4 text-muted-foreground" /></button>
              </div>
              <button
                onClick={useMyLocation}
                disabled={locating}
                className="w-full h-12 rounded-xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center justify-center gap-2 glow-accent disabled:opacity-60"
              >
                {locating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Crosshair className="w-4 h-4" />}
                {locating ? t('home.detecting') : t('home.useMyLocation')}
              </button>

              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  autoFocus
                  value={locationSearch}
                  onChange={(e) => setLocationSearch(e.target.value)}
                  placeholder={t('home.searchCity')}
                  className="w-full h-11 pl-10 pr-3 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring/30"
                />
              </div>
              <div className="space-y-1">
                {filteredLocations.map((loc) => (
                  <button
                    key={loc}
                    onClick={() => handleSelectLocation(loc)}
                    className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-secondary/50 transition-colors text-left"
                  >
                    <MapPin className="w-4 h-4 text-muted-foreground" />
                    <span className="text-sm text-foreground">{loc}</span>
                  </button>
                ))}
                {locationSearch && !filteredLocations.includes(locationSearch) && (
                  <button
                    onClick={() => handleSelectLocation(locationSearch)}
                    className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-secondary/50 transition-colors text-left"
                  >
                    <Search className="w-4 h-4 text-accent" />
                    <span className="text-sm text-accent font-medium">{t('home.useQuoted', { q: locationSearch })}</span>
                  </button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <Suspense fallback={null}><OnboardingTour active={isFirstTime} /></Suspense>
    </div>
  );
};

export default Home;
