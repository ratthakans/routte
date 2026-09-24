import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft, Footprints, Bike, Motorbike, Car,
  Flame, Sun, BookOpen, Heart, Check, Volume2,
} from 'lucide-react';
import {
  useRouteStore, type TransportMode,
  type Pace, type TimeOfDay, type SocialMode, type FoodRole, type Discovery,
} from '@/stores/useRouteStore';
import { supabase } from '@/integrations/supabase/client';
import { syncProfileFromStore } from '@/hooks/useAuthSession';
import InterestsSheet, { ALL_INTERESTS, interestLabel } from '@/components/InterestsSheet';
import { track } from '@/lib/analytics';

const moodDefs = [
  { id: 'energetic', icon: Flame },
  { id: 'calm', icon: Sun },
  { id: 'cultural', icon: BookOpen },
  { id: 'romantic', icon: Heart },
];

const transportDefs: { id: TransportMode; icon: any }[] = [
  { id: 'walk', icon: Footprints },
  { id: 'bike', icon: Bike },
  { id: 'motorbike', icon: Motorbike },
  { id: 'car', icon: Car },
];

const Preferences = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const {
    interests: storedInterests, setInterests, mood, setMood, transport, setTransport, energy, setEnergy,
    voiceCues, setVoiceCues,
    pace, setPace, timeOfDay, setTimeOfDay, socialMode, setSocialMode, foodRole, setFoodRole, discovery, setDiscovery,
  } = useRouteStore();
  const [saved, setSaved] = useState(false);
  const [editingInterests, setEditingInterests] = useState(false);

  useEffect(() => { track('preferences_opened'); }, []);

  useEffect(() => {
    const t = setTimeout(async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) await syncProfileFromStore(user.id);
    }, 400);
    return () => clearTimeout(t);
  }, [storedInterests, mood, transport]);

  const flash = () => { setSaved(true); setTimeout(() => setSaved(false), 1200); };
  const selectedInterests = ALL_INTERESTS.filter((i) => storedInterests.includes(i.id));

  return (
    <div className="min-h-screen flex flex-col bg-background pb-24 md:pb-24">
      <div className="w-full max-w-2xl mx-auto md:px-8 flex flex-col flex-1">
        <header className="flex items-center gap-3 px-5 pt-4 shrink-0">
          <button onClick={() => navigate(-1)} className="w-9 h-9 -ml-2 flex items-center justify-center text-foreground" aria-label="Back">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <span className="text-lg font-logo text-foreground">ROUTTE</span>
            <p className="text-[10px] text-muted-foreground tracking-wider flex items-center gap-1.5 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
              <span className="text-accent font-medium">{t('profile.preferences')}</span>
            </p>
          </div>
          {saved && (
            <motion.span initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="ml-auto flex items-center gap-1 text-[11px] text-emerald-400">
              <Check className="w-3 h-3" /> {t('common.saved')}
            </motion.span>
          )}
        </header>

        <div className="flex-1 px-5 pt-5 space-y-6">
          {/* Interests */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground">{t('profile.interests')}</h2>
              <button onClick={() => setEditingInterests(true)} className="text-[11px] font-bold text-accent">{t('common.edit') || 'Edit'}</button>
            </div>
            {selectedInterests.length === 0 ? (
              <button onClick={() => setEditingInterests(true)} className="w-full p-4 rounded-2xl border border-dashed border-border text-sm text-muted-foreground">
                {t('profile.noneYet')}
              </button>
            ) : (
              <div className="flex flex-wrap gap-2">
                {selectedInterests.map((i) => (
                  <span key={i.id} className="px-3 py-1.5 rounded-full bg-coral-light text-accent text-xs font-bold">
                    {interestLabel(t, i.id)}
                  </span>
                ))}
              </div>
            )}
          </section>

          {/* Transport */}
          <section>
            <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground mb-3">{t('profile.transport')}</h2>
            <div className="grid grid-cols-4 gap-2">
              {transportDefs.map((tp) => {
                const Icon = tp.icon;
                const sel = transport === tp.id;
                return (
                  <button
                    key={tp.id}
                    onClick={() => { setTransport(tp.id); flash(); }}
                    className={`relative h-20 rounded-2xl flex flex-col items-center justify-center gap-1.5 text-xs font-bold transition-colors ${sel ? 'text-accent-foreground' : 'text-foreground'}`}
                  >
                    {sel && <motion.span layoutId="pref-trans-pill" className="absolute inset-0 rounded-2xl bg-gradient-accent" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
                    {!sel && <span className="absolute inset-0 rounded-2xl surface-2 border border-border" />}
                    <Icon className="relative w-5 h-5" />
                    <span className="relative">{t(`profile.transports.${tp.id}`)}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Voice cues */}
          <section>
            <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground mb-3">
              {t('profile.voiceCues', 'Voice cues')}
            </h2>
            <button
              onClick={() => { setVoiceCues(!voiceCues); flash(); }}
              className="w-full flex items-center gap-3 p-4 rounded-2xl surface-2 border border-border text-left"
            >
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${voiceCues ? 'bg-gradient-accent text-accent-foreground' : 'bg-accent/10 text-accent'}`}>
                <Volume2 className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-foreground">
                  {t('profile.voiceCuesTitle', 'Spoken arrival cues')}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {t('profile.voiceCuesHint', 'Hear stop names as you arrive')}
                </p>
              </div>
              <span className={`relative w-11 h-6 rounded-full transition-colors ${voiceCues ? 'bg-accent' : 'bg-secondary'}`}>
                <motion.span
                  layout
                  className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-card shadow"
                  animate={{ x: voiceCues ? 20 : 0 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 32 }}
                />
              </span>
            </button>
          </section>
        </div>
      </div>

      <AnimatePresence>
        {editingInterests && (
          <InterestsSheet
            open={editingInterests}
            onClose={() => { setEditingInterests(false); flash(); }}
            selected={storedInterests}
            onChange={setInterests}
            energy={energy}
            onEnergyChange={setEnergy}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

export default Preferences;
