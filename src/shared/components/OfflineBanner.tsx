import { AnimatePresence, motion } from 'framer-motion';
import { WifiOff } from 'lucide-react';
import { useOnline } from '@/shared/hooks/useOnline';
import { useTranslation } from 'react-i18next';

const OfflineBanner = () => {
  const { t } = useTranslation();
  const online = useOnline();
  return (
    <AnimatePresence>
      {!online && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={{ y: -40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -40, opacity: 0 }}
          transition={{ duration: 0.2 }}
          // top-0 with a flat 8px margin put this inside the notch on every phone
          // with an inset — the one message that has to be readable was the one
          // sitting under the clock.
          className="fixed top-0 inset-x-0 z-[100] mx-auto max-w-md px-3 pt-[max(0.5rem,calc(env(safe-area-inset-top)+0.25rem))]"
        >
          <div className="flex items-center gap-2 rounded-xl bg-destructive/95 backdrop-blur text-destructive-foreground px-3 py-2 shadow-lg">
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <p className="text-[11px] font-semibold">
              {t('system.offline')}
            </p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default OfflineBanner;
