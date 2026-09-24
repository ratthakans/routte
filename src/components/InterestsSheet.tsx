import { motion, AnimatePresence } from 'framer-motion';
import { X, Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  Palette, TreePine, Utensils, Landmark, Music, Coffee,
  Waves, Mountain, Building2, ShoppingBag, Camera, Heart,
  Wine, Sparkles, BookOpen, Sun,
} from 'lucide-react';

export const ALL_INTERESTS = [
  { id: 'art', label: 'Art', icon: Palette },
  { id: 'nature', label: 'Nature', icon: TreePine },
  { id: 'food', label: 'Food', icon: Utensils },
  { id: 'history', label: 'History', icon: Landmark },
  { id: 'nightlife', label: 'Nightlife', icon: Music },
  { id: 'relaxation', label: 'Chill', icon: Coffee },
  { id: 'beach', label: 'Beach', icon: Waves },
  { id: 'mountain', label: 'Mountain', icon: Mountain },
  { id: 'temple', label: 'Temple', icon: Building2 },
  { id: 'market', label: 'Market', icon: ShoppingBag },
  { id: 'photography', label: 'Photo', icon: Camera },
  { id: 'wellness', label: 'Wellness', icon: Heart },
  { id: 'cafe', label: 'Café', icon: Coffee },
  { id: 'wine', label: 'Bars', icon: Wine },
  { id: 'shopping', label: 'Shopping', icon: Sparkles },
  { id: 'culture', label: 'Culture', icon: BookOpen },
  { id: 'sunset', label: 'Sunset', icon: Sun },
];

interface Props {
  open: boolean;
  onClose: () => void;
  selected: string[];
  onChange: (next: string[]) => void;
  energy?: number;
  onEnergyChange?: (n: number) => void;
}

const ENERGY_LABELS = ['Chill', 'Easy', 'Balanced', 'Active', 'Packed'];

const InterestsSheet = ({ open, onClose, selected, onChange, energy = 3, onEnergyChange }: Props) => {
  const { t } = useTranslation();
  const toggle = (id: string) => {
    onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  };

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
            className="w-full max-w-lg md:max-w-2xl bg-card rounded-t-3xl md:rounded-3xl md:my-8 p-5 space-y-4 max-h-[85vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-center"><div className="w-10 h-1 rounded-full bg-border" /></div>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-display font-bold text-foreground">Edit interests</h2>
                <p className="text-[11px] text-muted-foreground">{selected.length} selected · used by Routte</p>
              </div>
              <button onClick={onClose} aria-label="Close interests" className="w-8 h-8 rounded-full surface-2 flex items-center justify-center text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 md:grid-cols-4 gap-2 overflow-y-auto pb-2">
              {ALL_INTERESTS.map((it) => {
                const Icon = it.icon;
                const sel = selected.includes(it.id);
                return (
                  <button
                    key={it.id}
                    onClick={() => toggle(it.id)}
                    className={`relative aspect-square rounded-2xl border flex flex-col items-center justify-center gap-1.5 transition-colors ${
                      sel ? 'border-accent bg-coral-light' : 'border-border bg-background hover:border-accent/40'
                    }`}
                  >
                    <Icon className={`w-5 h-5 ${sel ? 'text-accent' : 'text-muted-foreground'}`} />
                    <span className={`text-[11px] font-bold ${sel ? 'text-accent' : 'text-foreground'}`}>{interestLabel(t, it.id)}</span>
                    {sel && (
                      <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-accent text-accent-foreground flex items-center justify-center">
                        <Check className="w-2.5 h-2.5" strokeWidth={3} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {onEnergyChange && (
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-foreground">Energy</span>
                  <span className="text-[11px] font-mono-data uppercase tracking-wider text-accent">{ENERGY_LABELS[energy - 1]}</span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      onClick={() => onEnergyChange(n)}
                      aria-label={`Energy ${ENERGY_LABELS[n - 1]}`}
                      className={`relative h-9 rounded-xl text-[11px] font-bold transition-colors ${
                        energy === n ? 'text-accent-foreground' : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {energy === n && (
                        <motion.span layoutId="energy-pill" className="absolute inset-0 rounded-xl bg-gradient-accent" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />
                      )}
                      <span className="relative">{n}</span>
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-muted-foreground">Routte paces stops &amp; dwell time around your energy.</p>
              </div>
            )}

            <button
              onClick={onClose}
              className="h-12 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm glow-accent"
            >
              Done
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default InterestsSheet;

/** The chip text in the member's language; the English label is the fallback. */
export const interestLabel = (t: (k: string, o?: Record<string, unknown>) => string, id: string): string => {
  const def = ALL_INTERESTS.find((i) => i.id === id);
  return t(`onboarding.interests.${id}`, { defaultValue: def?.label ?? id });
};
