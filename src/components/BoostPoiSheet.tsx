import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { X, Check, Sparkles, Crown } from 'lucide-react';
import { haptic } from '@/lib/haptic';

export type BoostTier = 'free' | 'verified' | 'featured';

interface Props {
  open: boolean;
  onClose: () => void;
  onChoose?: (tier: BoostTier) => void;
}

const TIERS: Array<{
  id: BoostTier; price: string | null; cadence: string;
  highlight?: boolean; icon?: 'sparkle' | 'crown';
}> = [
  {
    id: 'free', price: null, cadence: '',
  },
  {
    id: 'verified', price: '฿290', cadence: '/mo',
    highlight: true, icon: 'sparkle',
  },
  {
    id: 'featured', price: '฿990', cadence: '/mo',
    icon: 'crown',
  },
];

const BoostPoiSheet = ({ open, onClose, onChoose }: Props) => {
  const { t } = useTranslation();
  const handlePick = (tier: BoostTier) => {
    haptic('light');
    // Parent owns the flow (Stripe checkout for paid tiers, close for free).
    onChoose?.(tier);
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
            className="w-full max-w-lg md:max-w-2xl bg-card rounded-t-3xl md:rounded-3xl md:my-8 p-5 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-center"><div className="w-10 h-1 rounded-full bg-border" /></div>

            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-accent">{t('boost.eyebrow')}</p>
                <h2 className="text-xl font-display font-bold text-foreground mt-0.5">{t('boost.title')}</h2>
                <p className="text-xs text-muted-foreground mt-1">{t('boost.sub')}</p>
              </div>
              <button onClick={onClose} aria-label={t('common.close')} className="shrink-0">
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              {TIERS.map((tier) => (
                <button
                  key={tier.id}
                  onClick={() => handlePick(tier.id)}
                  className={`relative text-left p-4 rounded-2xl border transition-colors ${
                    tier.highlight
                      ? 'border-accent/50 bg-coral-light shadow-elevated'
                      : 'border-border surface-2 hover:border-accent/40'
                  }`}
                >
                  {tier.highlight && (
                    <span className="absolute -top-2 left-4 px-2 py-0.5 rounded-full bg-gradient-accent text-accent-foreground text-[9px] font-bold uppercase tracking-wider">
                      {t('landing.pricing.popular')}
                    </span>
                  )}
                  <div className="flex items-center gap-1.5 mb-2">
                    {tier.icon === 'sparkle' && <Sparkles className="w-3.5 h-3.5 text-accent" />}
                    {tier.icon === 'crown' && <Crown className="w-3.5 h-3.5 text-accent" />}
                    <span className="text-xs font-mono-data font-bold uppercase tracking-wider text-muted-foreground">
                      {t(`boost.${tier.id}.name`)}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1 mb-3">
                    <span className="text-2xl font-display font-bold text-foreground">
                      {tier.price ?? t('boost.free.price')}
                    </span>
                    <span className="text-xs text-muted-foreground">{tier.cadence}</span>
                  </div>
                  <ul className="space-y-1.5">
                    {(['f1', 'f2', 'f3'] as const).map((k) => (
                      <li key={k} className="flex items-start gap-1.5 text-[11px] text-foreground/90">
                        <Check className="w-3 h-3 text-accent mt-0.5 shrink-0" />
                        <span>{t(`boost.${tier.id}.${k}`)}</span>
                      </li>
                    ))}
                  </ul>
                  <div className={`mt-3 h-8 rounded-lg flex items-center justify-center text-[11px] font-bold uppercase tracking-wider ${
                    tier.highlight
                      ? 'bg-gradient-accent text-accent-foreground'
                      : 'border border-border text-foreground'
                  }`}>
                    {tier.id === 'free' ? t('boost.stayListed') : t('boost.choosePlan')}
                  </div>
                </button>
              ))}
            </div>

            <p className="text-[10px] text-muted-foreground text-center pt-1">
              {t('boost.footnote')}
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default BoostPoiSheet;
