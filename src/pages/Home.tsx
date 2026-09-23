import { motion, AnimatePresence } from 'framer-motion';
import { useState, lazy, Suspense } from 'react';
import {
  MapPin, X, Search, ArrowRight, ChevronRight, Loader2, Crosshair, Play, Navigation, Send,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import heroHomeNew from '@/assets/hero-home-new.webp';
import {
  useRouteStore, autoDaypart, STOPS_FOR, FEELING_BRIEF,
  type TimeBudget, type Feeling, type SocialMode,
} from '@/stores/useRouteStore';
import { supabase } from '@/integrations/supabase/client';
import { allRoutes } from '@/data/mockData';
import { track } from '@/lib/analytics';
import { haptic } from '@/lib/haptic';

const OnboardingTour = lazy(() => import('@/components/OnboardingTour'));
import { useAutoLocation } from '@/hooks/useAutoLocation';
import { useIdlePrefetch } from '@/hooks/useIdlePrefetch';

const popularLocations = [
  'Chiang Mai, Thailand', 'Bangkok, Thailand', 'Lampang, Thailand',
  'Phuket, Thailand', 'Krabi, Thailand', 'Pai, Thailand', 'Ayutthaya, Thailand',
  'Udon Thani, Thailand',
];

const TIMES: TimeBudget[] = ['short', 'half', 'full'];
const FEELINGS: Feeling[] = ['local', 'slow', 'food', 'nature', 'night', 'surprise'];
const WITH: SocialMode[] = ['solo', 'couple', 'friends', 'family'];

/**
 * Home is one question: how do you want to spend your time? Three rows of
 * answers and one button. Everything a traveller browses lives on Explore;
 * everything about them lives on You.
 */
const Home = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const {
    lastLocation, setLastLocation, currentRoute, savedRoutes, setCurrentRoute,
    transport, interests, mood, energy,
    timeBudget, setTimeBudget, feeling, setFeeling, socialMode, setSocialMode,
  } = useRouteStore();
  useAutoLocation();
  useIdlePrefetch([
    () => import('@/pages/Generating'),
    () => import('@/pages/WalkMode'),
    () => import('@/pages/Explore'),
  ]);
  const [showLocationDialog, setShowLocationDialog] = useState(false);
  const [locationSearch, setLocationSearch] = useState('');
  const [locating, setLocating] = useState(false);
  const [ask, setAsk] = useState('');

  const isFirstTime = !currentRoute && savedRoutes.length === 0;
  const cityShort = lastLocation.split(',')[0];
  const stops = STOPS_FOR[timeBudget];

  const tryDemo = () => {
    const demo = allRoutes.find((r) => r.city.toLowerCase().startsWith(cityShort.toLowerCase().slice(0, 4))) || allRoutes[0];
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

  const makeMyRoutte = () => {
    haptic('medium');
    // A feeling is a one-off brief for this Routte; with none chosen the
    // traveller's saved taste speaks for itself, exactly as before.
    const brief = feeling ? FEELING_BRIEF[feeling] : null;
    useRouteStore.getState().clearTrip();
    track('home_chip_selected', { time: timeBudget, feeling: feeling ?? 'none', with: socialMode ?? 'none' });
    navigate('/generating', {
      state: {
        location: lastLocation,
        transport,
        interests: brief ? brief.interests : interests,
        mood: brief ? brief.mood : mood,
        energy: brief?.energy ?? energy,
        daypart: brief?.daypart ?? autoDaypart(),
        discovery: brief?.discovery,
        stops,
        companions: socialMode,
        totalDays: 1,
        dayIndex: 0,
      },
    });
  };

  const sendAsk = () => {
    const q = ask.trim();
    if (!q) return;
    navigate('/concierge', { state: { ask: q } });
  };

  const Chip = ({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) => (
    <button
      onClick={() => { haptic('light'); onClick(); }}
      aria-pressed={active}
      className={`h-10 px-4 rounded-full text-[13px] font-semibold border transition-colors ${
        active
          ? 'bg-gradient-accent text-accent-foreground border-transparent shadow-md shadow-accent/20'
          : 'surface-2 border-border text-foreground/85 hover:border-accent/40'
      }`}
    >
      {children}
    </button>
  );

  const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <section className="mt-5">
      <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground mb-2">{label}</h2>
      <div className="flex flex-wrap gap-2">{children}</div>
    </section>
  );

  return (
    <div className="min-h-screen flex flex-col bg-background pb-28">
      <div className="w-full max-w-xl mx-auto px-5 flex flex-col flex-1">
        {/* Header — the logo and where you are */}
        <header className="flex items-center justify-between pt-4 shrink-0">
          <span className="text-lg font-logo text-foreground">ROUTTE</span>
          <button
            onClick={() => { setShowLocationDialog(true); setLocationSearch(''); }}
            aria-label={t('home.changeLocation', { loc: lastLocation })}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full surface-2 border border-border text-foreground text-[12px] font-semibold"
          >
            <MapPin className="w-3.5 h-3.5 text-accent" />
            <span className="max-w-[150px] truncate">{cityShort}</span>
            <ChevronRight className="w-3 h-3 opacity-60" />
          </button>
        </header>

        {currentRoute && (
          <motion.button
            initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
            onClick={() => navigate('/route')}
            className="mt-3 flex items-center gap-3 px-3 py-2 rounded-xl border border-accent/30 bg-coral-light text-left hover:border-accent/60 transition-colors"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
            <span className="text-[11px] font-mono-data uppercase tracking-wider text-accent">{t('home.resume')}</span>
            <span className="text-xs font-medium text-foreground truncate flex-1">{currentRoute.name}</span>
            <ArrowRight className="w-3.5 h-3.5 text-accent" />
          </motion.button>
        )}

        {/* The question */}
        <div className="relative mt-4 rounded-3xl overflow-hidden h-40 shrink-0">
          <img src={heroHomeNew} alt="" className="absolute inset-0 w-full h-full object-cover" {...({ fetchpriority: 'high' } as any)} decoding="async" />
          <div className="absolute inset-0 bg-gradient-to-t from-background via-background/60 to-background/0" />
          <div className="absolute bottom-4 left-4 right-4">
            <p className="text-[10px] text-accent uppercase tracking-[0.24em] font-bold mb-1">{cityShort} · {t('common.today')}</p>
            <h1 className="font-display font-bold text-foreground tracking-tight leading-[1.05] text-[28px]">
              {t('home.question')}
            </h1>
          </div>
        </div>

        <Row label={t('home.iHave')}>
          {TIMES.map((k) => (
            <Chip key={k} active={timeBudget === k} onClick={() => setTimeBudget(k)}>{t(`home.time.${k}`)}</Chip>
          ))}
        </Row>
        <Row label={t('home.imFeeling')}>
          {FEELINGS.map((k) => (
            <Chip key={k} active={feeling === k} onClick={() => setFeeling(feeling === k ? null : k)}>{t(`home.feeling.${k}`)}</Chip>
          ))}
        </Row>
        <Row label={t('home.imWith')}>
          {WITH.map((k) => (
            <Chip key={k} active={socialMode === k} onClick={() => setSocialMode(socialMode === k ? null : k)}>{t(`home.with.${k}`)}</Chip>
          ))}
        </Row>

        {/* The one button */}
        <button
          onClick={makeMyRoutte}
          className="mt-6 w-full h-14 rounded-2xl bg-gradient-accent text-accent-foreground font-display font-bold text-[15px] glow-accent active:scale-[0.99] transition-transform flex items-center justify-center gap-2"
        >
          {t('home.makeMyRoutte')} <ArrowRight className="w-4 h-4" />
        </button>
        <p className="mt-2 text-center text-[11px] text-muted-foreground">
          {t('home.makeSub', { count: stops, city: cityShort })}
        </p>

        {/* Walk Mode — the other way in, for someone already standing somewhere */}
        <button
          onClick={() => navigate('/walk')}
          className="mt-5 w-full rounded-2xl border border-border surface-2 p-3.5 flex items-center gap-3 text-left hover:border-accent/40 transition-colors"
        >
          <span className="w-10 h-10 rounded-xl bg-coral-light text-accent flex items-center justify-center shrink-0">
            <Navigation className="w-5 h-5" />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-display font-bold text-foreground">{t('walk.title')}</span>
            <span className="block text-[11px] text-muted-foreground mt-0.5">{t('home.walkSub')}</span>
          </span>
          <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
        </button>

        {/* In their own words */}
        <form
          onSubmit={(e) => { e.preventDefault(); sendAsk(); }}
          className="mt-3 flex items-center gap-2 rounded-2xl border border-border surface-2 pl-4 pr-1.5 h-12"
        >
          <input
            value={ask}
            onChange={(e) => setAsk(e.target.value)}
            placeholder={t('home.askPlaceholder')}
            className="flex-1 min-w-0 bg-transparent text-[13px] text-foreground placeholder:text-muted-foreground focus:outline-none"
            aria-label={t('home.askPlaceholder')}
            maxLength={300}
          />
          <button
            type="submit"
            disabled={!ask.trim()}
            aria-label={t('common.send')}
            className="w-9 h-9 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center disabled:opacity-40"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>

        {isFirstTime && (
          <motion.button
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}
            onClick={tryDemo}
            className="mt-5 w-full flex items-center gap-3 p-3 rounded-2xl border border-accent/30 bg-coral-light hover:border-accent/60 transition-colors text-left"
          >
            <span className="w-9 h-9 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center shadow-md shadow-accent/30 shrink-0">
              <Play className="w-4 h-4 fill-current" />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-[10px] font-mono-data uppercase tracking-wider text-accent font-bold">{t('home.firstTime')}</span>
              <span className="block text-xs font-medium text-foreground truncate">{t('home.trySampleRoute')}</span>
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-accent shrink-0" />
          </motion.button>
        )}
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
                    onClick={() => { setLastLocation(loc); setShowLocationDialog(false); }}
                    className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-secondary/50 transition-colors text-left"
                  >
                    <MapPin className="w-4 h-4 text-muted-foreground" />
                    <span className="text-sm text-foreground">{loc}</span>
                  </button>
                ))}
                {locationSearch && !filteredLocations.includes(locationSearch) && (
                  <button
                    onClick={() => { setLastLocation(locationSearch); setShowLocationDialog(false); }}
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
