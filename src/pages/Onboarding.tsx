import { motion } from 'framer-motion';
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { LocateFixed, ArrowRight } from 'lucide-react';
import { useRouteStore } from '@/stores/useRouteStore';
import { supabase } from '@/integrations/supabase/client';
import { track } from '@/lib/analytics';
import { markOnboardingComplete } from '@/hooks/useAuthSession';

/**
 * One screen, one ask: where you are. Everything Routte used to ask up front
 * (interests, pace, food, company) it now asks in the moment, on Home — how
 * much time, what feeling, who with — because that is the only time the
 * answer is true. Location is the one thing it can't work without.
 */
const Onboarding = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { setOnboardingComplete, setLastLocation, hasCompletedOnboarding } = useRouteStore();
  const [asking, setAsking] = useState(false);

  if (hasCompletedOnboarding) return <Navigate to="/home" replace />;

  const enter = async (how: 'located' | 'denied' | 'later') => {
    setOnboardingComplete();
    track('onboarding_completed', { location: how });
    // Write it to the profile row too, or the next auth event reads "not
    // onboarded" back. A failure still lets them in — the next profile read
    // sees the local flag and writes it again.
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) await markOnboardingComplete(session.user.id);
    } catch { /* retried on the next profile read */ }
    navigate('/home', { replace: true });
  };

  const allow = () => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return enter('denied');
    setAsking(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { data } = await supabase.functions.invoke('reverse-geocode', {
            body: { lat: pos.coords.latitude, lng: pos.coords.longitude },
          });
          const label: string | undefined = data?.label;
          if (label && label.toLowerCase() !== 'unknown') setLastLocation(label);
        } catch { /* keep the launch city */ }
        enter('located');
      },
      () => enter('denied'),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  };

  return (
    <div className="min-h-dvh flex flex-col bg-background safe-area-top px-5 py-6">
      <div className="w-full max-w-md mx-auto flex flex-col flex-1">
        <span className="text-sm font-logo">ROUTTE</span>
        <span className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-muted-foreground mt-0.5">{t('auth.descriptor')}</span>

        <motion.div
          initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}
          className="flex-1 flex flex-col justify-center"
        >
          {/* The radar, at rest — the same mark Walk Mode scans with. */}
          <div className="relative w-40 h-40 mx-auto mb-8" aria-hidden>
            {[0, 1, 2].map((i) => (
              <span key={i} className="absolute rounded-full border border-accent/25"
                style={{ inset: `${i * 22}px` }} />
            ))}
            <span className="absolute inset-0 rounded-full radar-sweep" />
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-accent shadow-[0_0_16px_hsl(var(--accent))]" />
          </div>

          <h1 className="text-3xl font-display font-bold text-foreground leading-tight text-center">
            {t('onboarding.locTitle')}
          </h1>
          <p className="text-sm text-muted-foreground text-center mt-3 leading-relaxed">
            {t('onboarding.locDesc')}
          </p>
        </motion.div>

        <div className="space-y-2.5">
          <button
            onClick={allow}
            disabled={asking}
            className="w-full h-14 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm disabled:opacity-60 flex items-center justify-center gap-2"
          >
            <LocateFixed className="w-4 h-4" /> {asking ? t('onboarding.locating') : t('onboarding.locAllow')}
          </button>
          <button
            onClick={() => enter('later')}
            className="w-full h-11 rounded-2xl border border-border text-foreground/80 text-xs font-semibold hover:border-accent/40 transition-colors flex items-center justify-center gap-1.5"
          >
            {t('onboarding.locLater')} <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <p className="text-[10px] text-muted-foreground text-center pt-1">{t('onboarding.locPrivacy')}</p>
        </div>
      </div>
    </div>
  );
};

export default Onboarding;
