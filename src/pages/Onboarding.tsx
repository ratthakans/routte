import { motion, AnimatePresence } from 'framer-motion';
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Palette, TreePine, Utensils, Landmark, Music, Coffee,
  Flame, Sun, BookOpen, Heart, ArrowRight, Sparkles,
  Leaf, Zap, Sunrise, CloudSun, Moon, User, Users, Home as HomeIcon,
  ChefHat, Gem, Star, Shuffle,
} from 'lucide-react';
import { useRouteStore, autoDaypart, type Pace, type TimeOfDay, type SocialMode, type FoodRole, type Discovery } from '@/stores/useRouteStore';
import { syncProfileFromStore } from '@/hooks/useAuthSession';
import { supabase } from '@/integrations/supabase/client';
import { track } from '@/lib/analytics';

const interestDefs = [
  { id: 'art', icon: Palette },
  { id: 'nature', icon: TreePine },
  { id: 'food', icon: Utensils },
  { id: 'history', icon: Landmark },
  { id: 'nightlife', icon: Music },
  { id: 'relaxation', icon: Coffee },
];

const moodDefs = [
  { id: 'energetic', icon: Flame },
  { id: 'calm', icon: Sun },
  { id: 'cultural', icon: BookOpen },
  { id: 'romantic', icon: Heart },
];

// Lifestyle dimensions — one screen, quick chips
const paceDefs: { id: Pace; label: string; icon: any }[] = [
  { id: 'chill', label: 'Chill', icon: Leaf },
  { id: 'balanced', label: 'Balanced', icon: Sun },
  { id: 'packed', label: 'Packed', icon: Zap },
];
const todDefs: { id: TimeOfDay; label: string; icon: any }[] = [
  { id: 'early_bird', label: 'Early bird', icon: Sunrise },
  { id: 'daytime', label: 'Daytime', icon: CloudSun },
  { id: 'night_owl', label: 'Night owl', icon: Moon },
];
const socialDefs: { id: SocialMode; label: string; icon: any }[] = [
  { id: 'solo', label: 'Solo', icon: User },
  { id: 'couple', label: 'Couple', icon: Heart },
  { id: 'friends', label: 'Friends', icon: Users },
  { id: 'family', label: 'Family', icon: HomeIcon },
];
const foodDefs: { id: FoodRole; label: string; icon: any }[] = [
  { id: 'foodie', label: 'Foodie', icon: ChefHat },
  { id: 'mix', label: 'Mix', icon: Shuffle },
  { id: 'fuel', label: 'Just fuel', icon: Coffee },
];
const discoDefs: { id: Discovery; label: string; icon: any }[] = [
  { id: 'hidden_gems', label: 'Hidden gems', icon: Gem },
  { id: 'popular', label: 'Popular spots', icon: Star },
  { id: 'mix', label: 'Mix', icon: Shuffle },
];

const Onboarding = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const {
    setInterests, setMood, setOnboardingComplete, setLastLocation, hasCompletedOnboarding, lastLocation,
    setPace, setTimeOfDay, setSocialMode, setFoodRole, setDiscovery,
  } = useRouteStore();

  const [step, setStep] = useState(0);
  const [pickInterests, setPickInterests] = useState<string[]>([]);
  const [pickMood, setPickMood] = useState<string | null>(null);
  const [pace, setPaceLocal] = useState<Pace | null>(null);
  const [tod, setTod] = useState<TimeOfDay | null>(null);
  const [social, setSocial] = useState<SocialMode | null>(null);
  const [food, setFood] = useState<FoodRole | null>(null);
  const [disco, setDisco] = useState<Discovery | null>(null);

  if (hasCompletedOnboarding) return <Navigate to="/home" replace />;

  const toggleInterest = (id: string) =>
    setPickInterests((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const TOTAL = 3;
  const finish = async () => {
    setInterests(pickInterests);
    setMood(pickMood);
    setPace(pace);
    setTimeOfDay(tod);
    setSocialMode(social);
    setFoodRole(food);
    setDiscovery(disco);
    setOnboardingComplete();
    track('onboarding_completed', {
      interests: pickInterests.length, mood: pickMood,
      pace, time_of_day: tod, social_mode: social, food_role: food, discovery: disco,
    });
    const { data } = await supabase.auth.getSession();
    if (data.session) await syncProfileFromStore(data.session.user.id);
    // Instant first route: don't drop a brand-new member on an empty Home —
    // go straight to generating with everything they just told us. The aha
    // moment happens in the first 60 seconds, not behind another button.
    const { transport, energy } = useRouteStore.getState();
    navigate('/generating', {
      replace: true,
      state: {
        location: lastLocation || 'Bangkok, Thailand',
        transport,
        interests: pickInterests,
        mood: pickMood,
        energy,
        daypart: autoDaypart(),
      },
    });
  };

  const next = async () => {
    if (step < TOTAL - 1) return setStep((s) => s + 1);
    await finish();
  };

  // Respect wherever the traveller already is instead of forcing Bangkok.
  const skipCity = (lastLocation || 'Bangkok, Thailand').split(',')[0].trim();
  const skipOnboarding = () => {
    if (!lastLocation) setLastLocation('Bangkok, Thailand');
    setOnboardingComplete();
    track('onboarding_skipped', { destination: skipCity });
    navigate('/home', { replace: true });
  };

  const canNext =
    step === 0 ? pickInterests.length > 0 :
    step === 1 ? !!pickMood :
    true; // lifestyle step is fully optional

  return (
    <div className="min-h-dvh flex flex-col bg-background safe-area-top px-5 py-6">
      <div className="w-full max-w-2xl mx-auto flex flex-col flex-1">
      <div className="flex items-center justify-between mb-6">
        <span className="text-sm font-logo">ROUTTE</span>
        <div className="flex items-center gap-3">
          <div className="flex gap-1.5">
            {Array.from({ length: TOTAL }).map((_, i) => (
              <div key={i} className={`h-1 rounded-full transition-all ${i <= step ? 'w-6 bg-accent' : 'w-3 bg-border'}`} />
            ))}
          </div>
          <button
            onClick={() => { setOnboardingComplete(); navigate('/home', { replace: true }); }}
            className="text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            {t('common.skip')}
          </button>
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={step}
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          transition={{ duration: 0.25 }}
          className="flex-1 flex flex-col"
        >
          {step === 0 && (
            <>
              <h1 className="text-2xl font-display font-bold text-foreground mb-1">{t('onboarding.step1Title')}</h1>
              <p className="text-sm text-muted-foreground mb-6">{t('onboarding.step1Desc')}</p>
              <div className="grid grid-cols-3 md:grid-cols-6 gap-3">
                {interestDefs.map((it) => {
                  const Icon = it.icon;
                  const sel = pickInterests.includes(it.id);
                  return (
                    <button
                      key={it.id}
                      onClick={() => toggleInterest(it.id)}
                      className={`aspect-square rounded-2xl border-2 flex flex-col items-center justify-center gap-1.5 transition-all ${
                        sel ? 'border-accent bg-coral-light' : 'border-border bg-card'
                      }`}
                    >
                      <Icon className={`w-6 h-6 ${sel ? 'text-accent' : 'text-muted-foreground'}`} />
                      <span className={`text-xs font-medium ${sel ? 'text-accent' : 'text-foreground'}`}>{t(`onboarding.interests.${it.id}`)}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <h1 className="text-2xl font-display font-bold text-foreground mb-1">{t('onboarding.step2Title')}</h1>
              <p className="text-sm text-muted-foreground mb-6">{t('onboarding.step2Desc')}</p>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {moodDefs.map((m) => {
                  const Icon = m.icon;
                  const sel = pickMood === m.id;
                  return (
                    <button
                      key={m.id}
                      onClick={() => setPickMood(sel ? null : m.id)}
                      className={`p-5 rounded-2xl border-2 flex flex-col items-start gap-2 transition-all ${
                        sel ? 'border-accent bg-coral-light' : 'border-border bg-card'
                      }`}
                    >
                      <Icon className={`w-5 h-5 ${sel ? 'text-accent' : 'text-muted-foreground'}`} />
                      <span className={`text-sm font-bold ${sel ? 'text-accent' : 'text-foreground'}`}>{t(`onboarding.moods.${m.id}`)}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <h1 className="text-2xl font-display font-bold text-foreground mb-1">{t('onboarding.step3Title')}</h1>
              <p className="text-sm text-muted-foreground mb-6">{t('onboarding.step3Desc')}</p>

              <LifestyleRow label="Pace" defs={paceDefs} value={pace} onChange={(v) => setPaceLocal(pace === v ? null : v)} />
              <LifestyleRow label="Time of day" defs={todDefs} value={tod} onChange={(v) => setTod(tod === v ? null : v)} />
              <LifestyleRow label="Travelling as" defs={socialDefs} value={social} onChange={(v) => setSocial(social === v ? null : v)} />
              <LifestyleRow label="Food" defs={foodDefs} value={food} onChange={(v) => setFood(food === v ? null : v)} />
              <LifestyleRow label="Discovery" defs={discoDefs} value={disco} onChange={(v) => setDisco(disco === v ? null : v)} />
            </>
          )}

        </motion.div>
      </AnimatePresence>

      <div className="mt-6 md:mt-8 space-y-2.5 md:max-w-md md:mx-auto md:w-full">
        <button
          onClick={next}
          disabled={!canNext}
          className="w-full h-14 rounded-2xl bg-accent text-accent-foreground font-bold text-sm hover:opacity-90 transition-opacity disabled:opacity-30 flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          {step < TOTAL - 1 ? (
            <>{t('common.continue')} <ArrowRight className="w-4 h-4" /></>
          ) : (
            <><Sparkles className="w-4 h-4" /> {t('onboarding.enter')}</>
          )}
        </button>
        <button
          onClick={skipOnboarding}
          className="w-full h-11 rounded-2xl border border-border text-foreground/80 text-xs font-semibold hover:border-accent/40 hover:text-foreground transition-colors flex items-center justify-center gap-1.5"
        >
          {t('onboarding.skipExplore', { city: skipCity })} <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
      </div>
    </div>
  );
};

function LifestyleRow<T extends string>({
  label, defs, value, onChange,
}: {
  label: string;
  defs: { id: T; label: string; icon: any }[];
  value: T | null;
  onChange: (v: T) => void;
}) {
  return (
    <div className="mb-4">
      <p className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground mb-2">{label}</p>
      <div className="flex flex-wrap gap-2">
        {defs.map((d) => {
          const Icon = d.icon;
          const sel = value === d.id;
          return (
            <button
              key={d.id}
              onClick={() => onChange(d.id)}
              className={`inline-flex items-center gap-1.5 px-3 h-10 rounded-full text-xs font-bold transition-all ${
                sel ? 'bg-gradient-accent text-accent-foreground shadow-md shadow-accent/30' : 'surface-2 border border-border text-foreground'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {d.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default Onboarding;
