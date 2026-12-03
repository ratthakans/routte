import { motion, AnimatePresence } from 'framer-motion';
import { useState, useEffect, lazy, Suspense } from 'react';
import {
  MapPin, X, ArrowRight, ChevronRight, Loader2, Crosshair, Play, Navigation, Send,
  Footprints, Bike, Car, Crown, Motorbike, Compass, Check, Users,
  Coffee, Utensils, Mountain, Moon, Sparkles, Store,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import heroHomeNew from '@/assets/hero-home-new.webp';
import imgMarket from '@/assets/stop-market.webp';
import imgCoffee from '@/assets/stop-coffee.webp';
import imgFood from '@/assets/stop-food.webp';
import imgTrek from '@/assets/act-trekking.webp';
import imgNight from '@/assets/pick-night.webp';
import imgArt from '@/assets/stop-art.webp';
import {
  useRouteStore, autoDaypart, STOPS_FOR, FEELING_BRIEF,
  type TimeBudget, type Feeling, type SocialMode, type TransportMode,
} from '@/stores/useRouteStore';
import { supabase } from '@/integrations/supabase/client';
import { track } from '@/lib/analytics';
import { haptic } from '@/lib/haptic';

const OnboardingTour = lazy(() => import('@/components/OnboardingTour'));
import { useAutoLocation } from '@/hooks/useAutoLocation';
import CityPicker from '@/components/CityPicker';
import { isLiveCity, cityDisplayName, isSampleLocation } from '@/lib/cities';
import { SampleBanner } from '@/components/SampleNotice';
import { useIdlePrefetch } from '@/hooks/useIdlePrefetch';

const TIMES: TimeBudget[] = ['short', 'half', 'full'];
// The feeling is picked with a photo, not a word: six cards, one tap to choose,
// one tap to let go. Same six answers as before.
const FEELINGS: { id: Feeling; img: string; icon: typeof Coffee }[] = [
  { id: 'local', img: imgMarket, icon: Store },
  { id: 'slow', img: imgCoffee, icon: Coffee },
  { id: 'food', img: imgFood, icon: Utensils },
  { id: 'nature', img: imgTrek, icon: Mountain },
  { id: 'night', img: imgNight, icon: Moon },
  { id: 'surprise', img: imgArt, icon: Sparkles },
];
const WITH: SocialMode[] = ['solo', 'couple', 'friends', 'family'];
// Asked before the day is made, not after: a Routte built for a car and then
// walked started 3.5 km away. Walking keeps the day in one neighbourhood.
const MODES: { id: TransportMode; icon: typeof Car }[] = [
  { id: 'walk', icon: Footprints }, { id: 'bike', icon: Bike }, { id: 'motorbike', icon: Motorbike }, { id: 'car', icon: Car },
];

/** Glass chip: 44px tall so it is an easy tap, solid accent when chosen. */
const GlassChip = ({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) => (
  <button
    onClick={() => { haptic('light'); onClick(); }}
    aria-pressed={active}
    className={`px-4 h-11 inline-flex items-center gap-1.5 rounded-full text-[13px] font-bold transition-colors ${
      active ? 'bg-gradient-accent text-accent-foreground' : 'glass-strong text-foreground/85'
    }`}
  >
    {children}
  </button>
);

const Eyebrow = ({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) => (
  <div className="flex items-center justify-between mb-2.5">
    <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground">{children}</h2>
    {right}
  </div>
);

/**
 * Home is one question: how do you want to spend your time? A hero with the
 * button and the time in it, photo cards for the feeling, chips for the rest. Everything a traveller browses lives on Explore;
 * everything about them lives on You.
 */
const Home = () => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const th = i18n.language.startsWith('th');

  const {
    lastLocation, setLastLocation, currentRoute, savedRoutes,
    transport, setTransport, interests, mood, energy,
    timeBudget, setTimeBudget, feeling, setFeeling, socialMode, setSocialMode,
  } = useRouteStore();
  useAutoLocation();
  useIdlePrefetch([
    () => import('@/pages/Generating'),
    () => import('@/pages/WalkMode'),
    () => import('@/pages/Explore'),
  ]);
  const [showLocationDialog, setShowLocationDialog] = useState(false);
  const [locating, setLocating] = useState(false);
  const [ask, setAsk] = useState('');
  const sample = isSampleLocation(lastLocation);
  // Free Routtes left this month — shown before the button, not discovered
  // after a wait at the free-limit wall. null = Pro (unlimited) or unknown.
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    let off = false;
    (supabase.rpc as any)('my_routte_allowance').then(({ data }: { data: { left: number | null } | null }) => {
      if (!off && data && typeof data.left === 'number') setLeft(data.left);
    }, () => {});
    return () => { off = true; };
  }, []);
  const outOfFree = left === 0;

  const isFirstTime = !currentRoute && savedRoutes.length === 0;
  // What people read: "เชียงใหม่" in Thai, "Chiang Mai" in English.
  const cityLabel = cityDisplayName(lastLocation, i18n.language);
  const stops = STOPS_FOR[timeBudget];

  // The sample day (made-up places, labelled as such) — same page signed-out
  // visitors see from the sign-in screen.
  const tryDemo = () => navigate('/demo');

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
          // Asked for by tap — GPS is in charge of the city again.
          setLastLocation(data.label, 'gps');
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

  const makeMyRoutte = (ownWords?: string) => {
    haptic('medium');
    if (outOfFree) { navigate('/upgrade?from=home_limit'); return; }
    // A feeling is a one-off brief for this Routte; with none chosen the
    // traveller's saved taste speaks for itself, exactly as before.
    const brief = feeling ? FEELING_BRIEF[feeling] : null;
    track('home_chip_selected', { time: timeBudget, feeling: feeling ?? 'none', with: socialMode ?? 'none', own_words: !!ownWords });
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
        ...(ownWords ? { brief: ownWords } : {}),
      },
    });
  };

  // Their own words make a Routte, the same as the button does — the three
  // answers above still apply. (This used to open a chat screen: an assistant
  // to talk to is exactly the "AI as the product" the direction moved away from.)
  const sendAsk = () => {
    const q = ask.trim();
    if (!q) return;
    makeMyRoutte(q.slice(0, 300));
  };

  return (
    <div className="min-h-screen flex flex-col bg-background pb-[calc(7.5rem+env(safe-area-inset-bottom))]">
      <div className="w-full max-w-xl mx-auto flex flex-col flex-1">
        {/* Header — the logo, one line of what Routte is, Walk Mode on the right */}
        <header className="flex items-center justify-between px-5 pt-4 shrink-0">
          <div className="min-w-0">
            <span className="text-lg font-logo text-foreground">ROUTTE</span>
            <p className="text-[11px] text-muted-foreground flex items-center gap-1.5 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse shrink-0" />
              <span className="truncate">{t('home.tagline')}</span>
            </p>
          </div>
          <button
            onClick={() => navigate('/walk')}
            aria-label={t('walk.title')}
            className="h-11 px-4 shrink-0 rounded-full border border-accent/40 bg-accent/10 text-accent flex items-center gap-1.5 text-[12px] font-bold"
          >
            <Navigation className="w-4 h-4" /> {t('home.walkShort')}
          </button>
        </header>

        {currentRoute && (
          <motion.button
            initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
            onClick={() => navigate('/route')}
            className="mx-5 mt-3 flex items-center gap-3 px-3 min-h-11 py-2 rounded-xl border border-accent/30 bg-coral-light text-left hover:border-accent/60 transition-colors"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
            <span className="text-[11px] font-mono-data uppercase tracking-wider text-accent">{t('home.resume')}</span>
            <span className="text-xs font-medium text-foreground truncate flex-1">{currentRoute.name}</span>
            <ArrowRight className="w-3.5 h-3.5 text-accent" />
          </motion.button>
        )}

        {/* Outside an open city Routte still plans a day, but it has no local
            stories there yet — say so rather than make the same promise. */}
        {sample && <div className="px-5"><SampleBanner variant="home" compact className="mt-3" /></div>}

        {!sample && !isLiveCity(lastLocation) && (
          <div className="mx-5 mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-[12px] text-foreground">
            {t('cities.notOpenYet', { city: cityLabel })}{' '}
            <button onClick={() => setShowLocationDialog(true)} className="font-bold text-accent underline underline-offset-2">{t('cities.pickOpen')}</button>
          </div>
        )}

        {/* HERO — the question, how long, and the one button, together */}
        <div
          className="relative mx-5 mt-4 rounded-3xl overflow-hidden shrink-0 shadow-elevated"
          style={{ height: 'min(58vh, 460px)' }}
        >
          <img src={heroHomeNew} alt="" className="absolute inset-0 w-full h-full object-cover" {...({ fetchpriority: 'high' } as any)} decoding="async" />
          <div className="absolute inset-0 bg-gradient-to-t from-background via-background/70 to-background/10" />

          <div className="absolute top-2 left-2 right-4 flex items-center justify-between">
            <button
              onClick={() => setShowLocationDialog(true)}
              aria-label={t('home.changeLocation', { loc: lastLocation })}
              className="h-11 px-2 flex items-center"
            >
              <span className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-full glass-strong text-foreground text-[12px] font-semibold">
                <MapPin className="w-3.5 h-3.5 text-accent" />
                <span className="max-w-[150px] truncate">{cityLabel}</span>
                <ChevronRight className="w-3 h-3 opacity-60" />
              </span>
            </button>
            {left != null && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-background/40 backdrop-blur-md border border-border/40 text-[11px] text-foreground/90">
                <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                {outOfFree ? t('home.freeUsedUp') : t('home.freeLeft', { n: left })}
              </span>
            )}
          </div>

          <div className="absolute bottom-5 left-5 right-5">
            <p className="text-[10px] text-accent uppercase tracking-[0.24em] font-bold mb-2">{cityLabel} · {t('common.today')}</p>
            <h1 className="leading-[1.05]">
              <span className={`block font-display font-bold text-foreground tracking-tight ${th ? 'text-[34px]' : 'text-[38px]'}`}>{t('home.questionA')}</span>
              <span className={`block font-serif-editorial italic ${th ? 'text-[34px] text-accent font-bold' : 'text-[40px] text-foreground'}`}>{t('home.questionB')}</span>
            </h1>

            <button
              onClick={() => makeMyRoutte()}
              className="mt-4 inline-flex items-center gap-2 px-5 h-12 rounded-full bg-gradient-accent text-accent-foreground font-display font-bold text-[15px] glow-accent active:scale-[0.98] transition-transform"
            >
              {outOfFree ? <><Crown className="w-4 h-4" /> {t('home.outOfFreeCta')}</> : <><Compass className="w-4 h-4" /> {t('home.makeMyRoutte')} <ArrowRight className="w-4 h-4" /></>}
            </button>

            <div className="mt-3 flex items-center gap-1.5 flex-wrap" role="group" aria-label={t('home.iHave')}>
              {TIMES.map((k) => (
                <GlassChip key={k} active={timeBudget === k} onClick={() => setTimeBudget(k)}>{t(`home.time.${k}`)}</GlassChip>
              ))}
            </div>
            <p className="mt-2 text-[12px] text-muted-foreground">
              {sample ? t('home.makeSubSample', { count: stops }) : t('home.makeSub', { count: stops, city: cityLabel })}
            </p>
          </div>
        </div>

        {/* Feeling — photo cards: the traveller picks, one tap on, one tap off */}
        <section className="px-5 pt-6">
          <Eyebrow right={<span className="text-[11px] text-muted-foreground">{t('home.optional')}</span>}>{t('home.imFeeling')}</Eyebrow>
          <div className="grid grid-cols-3 gap-2">
            {FEELINGS.map(({ id, img, icon: Icon }) => {
              const on = feeling === id;
              return (
                <button
                  key={id}
                  onClick={() => { haptic('light'); setFeeling(on ? null : id); }}
                  aria-pressed={on}
                  className={`relative aspect-[4/5] rounded-2xl overflow-hidden border text-left transition-colors ${on ? 'border-accent shadow-elevated' : 'border-border'}`}
                >
                  <img src={img} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-t from-background via-background/40 to-transparent" />
                  <div className="absolute top-2 left-2 right-2 flex items-start justify-between">
                    <span className={`w-7 h-7 rounded-lg flex items-center justify-center backdrop-blur-md ${on ? 'bg-gradient-accent text-accent-foreground' : 'bg-background/60 border border-border/50 text-foreground'}`}>
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    {on && <span className="w-5 h-5 rounded-full bg-accent text-accent-foreground flex items-center justify-center"><Check className="w-3 h-3" /></span>}
                  </div>
                  <p className="absolute bottom-2 left-2.5 right-2 text-[13px] font-display font-bold text-foreground leading-tight">{t(`home.feeling.${id}`)}</p>
                </button>
              );
            })}
          </div>
        </section>

        <section className="px-5 pt-5">
          <Eyebrow>{t('home.imWith')}</Eyebrow>
          <div className="flex flex-wrap gap-2">
            {WITH.map((k) => (
              <GlassChip key={k} active={socialMode === k} onClick={() => setSocialMode(socialMode === k ? null : k)}>
                {k === 'friends' || k === 'family' ? <Users className="w-3.5 h-3.5" /> : null}{t(`home.with.${k}`)}
              </GlassChip>
            ))}
          </div>
        </section>

        <section className="px-5 pt-5">
          <Eyebrow>{t('home.goBy')}</Eyebrow>
          <div className="flex flex-wrap gap-2">
            {MODES.map(({ id, icon: Icon }) => (
              <GlassChip key={id} active={transport === id} onClick={() => setTransport(id)}>
                <Icon className="w-3.5 h-3.5" />{t(`profile.transports.${id}`)}
              </GlassChip>
            ))}
          </div>
        </section>

        {/* In their own words */}
        <form
          onSubmit={(e) => { e.preventDefault(); sendAsk(); }}
          className="mx-5 mt-6 flex items-center gap-2 rounded-2xl glass-strong pl-4 pr-1.5 h-14"
        >
          <input
            value={ask}
            onChange={(e) => setAsk(e.target.value)}
            placeholder={t('home.askPlaceholder')}
            className="flex-1 min-w-0 bg-transparent text-[14px] text-foreground placeholder:text-muted-foreground focus:outline-none"
            aria-label={t('home.askPlaceholder')}
            maxLength={300}
          />
          <button
            type="submit"
            disabled={!ask.trim()}
            aria-label={t('common.send')}
            className="w-11 h-11 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center disabled:opacity-40"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>

        {isFirstTime && (
          <motion.button
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}
            onClick={tryDemo}
            className="mx-5 mt-4 flex items-center gap-3 p-3 rounded-2xl border border-accent/30 bg-coral-light hover:border-accent/60 transition-colors text-left"
          >
            <span className="w-11 h-11 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center shadow-md shadow-accent/30 shrink-0">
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

              <CityPicker onPick={(loc) => { setLastLocation(loc); setShowLocationDialog(false); }} />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <Suspense fallback={null}><OnboardingTour active={isFirstTime} /></Suspense>
    </div>
  );
};

export default Home;
