import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Sparkles, Compass, Navigation, ArrowRight, X } from 'lucide-react';

// Three steps for the three ways in: what Routte is, the one button, and
// Walk Mode. Wording lives in the locale files under `tour`.
const STEPS = [
  { icon: Sparkles, key: 'welcome' },
  { icon: Compass, key: 'make' },
  { icon: Navigation, key: 'walk' },
] as const;

// v2: the home screen changed shape (the v1 tour pointed at a hero card that
// no longer exists), so a first-timer who dismissed v1 sees the new one.
const KEY = 'routte_tour_v2_done';

interface Props {
  /** Only mount when the user is new — parent decides. */
  active: boolean;
}

const OnboardingTour = ({ active }: Props) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!active) return;
    try {
      if (localStorage.getItem(KEY)) return;
    } catch { /* ignore */ }
    const t = window.setTimeout(() => setOpen(true), 600);
    return () => window.clearTimeout(t);
  }, [active]);

  const dismiss = () => {
    try { localStorage.setItem(KEY, '1'); } catch { /* ignore */ }
    setOpen(false);
  };

  const next = () => {
    if (step < STEPS.length - 1) setStep((s) => s + 1);
    else dismiss();
  };

  const cur = STEPS[step];
  const Icon = cur?.icon;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-[60] bg-foreground/55 backdrop-blur-sm flex items-end md:items-center justify-center"
          onClick={dismiss}
          role="dialog"
          aria-modal="true"
          aria-label={t('tour.aria')}
        >
          <motion.div
            initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 30 }}
            className="w-full max-w-md bg-card rounded-t-3xl md:rounded-3xl md:my-8 p-6 space-y-5 shadow-elevated relative overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-gradient-accent opacity-20 blur-3xl pointer-events-none" />
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono-data uppercase tracking-[0.24em] text-accent font-bold">
                {t('tour.step', { n: step + 1, total: STEPS.length })}
              </span>
              <button onClick={dismiss} aria-label={t('tour.skip')} className="w-8 h-8 rounded-full surface-2 flex items-center justify-center text-muted-foreground">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="w-12 h-12 rounded-2xl bg-gradient-accent text-accent-foreground flex items-center justify-center shadow-md shadow-accent/30">
              {Icon && <Icon className="w-5 h-5" />}
            </div>

            <div className="space-y-1.5">
              <h2 className="text-xl font-display font-bold text-foreground tracking-tight">{t(`tour.${cur.key}.title`)}</h2>
              <p className="text-sm text-muted-foreground leading-relaxed">{t(`tour.${cur.key}.body`)}</p>
            </div>

            <div className="flex items-center gap-1.5">
              {STEPS.map((_, i) => (
                <span
                  key={i}
                  className={`h-1 rounded-full transition-all ${i === step ? 'w-6 bg-accent' : 'w-1.5 bg-border'}`}
                />
              ))}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                onClick={dismiss}
                className="flex-1 h-11 rounded-2xl border border-border text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
              >
                {t('tour.skip')}
              </button>
              <button
                onClick={next}
                className="flex-1 h-11 rounded-2xl bg-gradient-accent text-accent-foreground text-sm font-bold flex items-center justify-center gap-1.5 glow-accent"
              >
                {step < STEPS.length - 1 ? t('tour.next') : t('tour.go')}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default OnboardingTour;
