import { AnimatePresence, motion } from 'framer-motion';
import { X, Footprints, Bike, Motorbike, Car, Navigation, ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useEscapeKey } from '@/hooks/useEscapeKey';
import type { TransportMode } from '@/stores/useRouteStore';
import WalkFreeBadge from '@/components/WalkFreeBadge';

interface Props {
  open: boolean;
  current?: TransportMode;
  onClose: () => void;
  /** Routte Mode — follow this route by the chosen means */
  onStart: (mode: TransportMode) => void;
  /** Walk Mode — drop the plan and take the hour around where you stand */
  onWalkMode: () => void;
}

const MODES: { id: TransportMode; icon: typeof Car }[] = [
  { id: 'walk', icon: Footprints },
  { id: 'bike', icon: Bike },
  { id: 'motorbike', icon: Motorbike },
  { id: 'car', icon: Car },
];

/**
 * Where Routte Mode and Walk Mode meet. The two are not separate products on
 * the home screen; the choice is made here, at the moment of going.
 */
const StartModeSheet = ({ open, current, onClose, onStart, onWalkMode }: Props) => {
  const { t } = useTranslation();
  useEscapeKey(open, onClose);
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-foreground/40 backdrop-blur-sm flex items-end md:items-center justify-center"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'tween', duration: 0.25 }}
            className="w-full max-w-lg bg-card rounded-t-3xl md:rounded-3xl p-5 pb-[max(1.75rem,env(safe-area-inset-bottom))] space-y-4"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={t('startMode.title')}
          >
            <div className="flex justify-center"><div className="w-10 h-1 rounded-full bg-border" /></div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-accent">{t('startMode.eyebrow')}</p>
                <h2 className="text-lg font-display font-bold text-foreground mt-0.5">{t('startMode.title')}</h2>
              </div>
              <button onClick={onClose} aria-label={t('common.close')} className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-secondary/60">
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {MODES.map(({ id, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => onStart(id)}
                  className={`h-20 rounded-2xl border flex flex-col items-center justify-center gap-1.5 transition-colors ${
                    current === id ? 'border-accent bg-accent/10 text-foreground' : 'border-border surface-2 text-foreground/85 hover:border-accent/40'
                  }`}
                >
                  <Icon className="w-5 h-5 text-accent" />
                  <span className="text-[11px] font-bold">{t(`profile.transports.${id}`)}</span>
                </button>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground -mt-1">{t('startMode.routteModeSub')}</p>

            <div className="flex items-center gap-3 text-[10px] font-mono-data uppercase tracking-[0.2em] text-muted-foreground">
              <span className="h-px flex-1 bg-border" /> {t('startMode.or')} <span className="h-px flex-1 bg-border" />
            </div>

            <button
              onClick={onWalkMode}
              className="w-full rounded-2xl border border-accent/40 bg-coral-light p-4 flex items-center gap-3 text-left hover:border-accent transition-colors"
            >
              <span className="w-10 h-10 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center shrink-0">
                <Navigation className="w-5 h-5" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="flex items-center gap-2 text-sm font-display font-bold text-foreground">{t('walk.title')} <WalkFreeBadge /></span>
                <span className="block text-[11px] text-muted-foreground mt-0.5">{t('startMode.walkModeSub')}</span>
              </span>
              <ArrowRight className="w-4 h-4 text-accent shrink-0" />
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default StartModeSheet;
