import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { issueToken } from '@/lib/passport';
import { haptic } from '@/lib/haptic';
import CountdownCode from '@/shared/redeem/CountdownCode';
import StaffCard from '@/shared/redeem/StaffCard';

interface Props {
  open: boolean;
  onClose: () => void;
  tierIcon: string;
  memberName: string;
}

/**
 * The dynamic passport QR a merchant scans: the member's sheet around the
 * shared one-time code (single-use, 60s TTL, minted server-side, refreshed as
 * it expires — see CountdownCode) and the bilingual staff card.
 */
const PassportQR = ({ open, onClose, tierIcon, memberName }: Props) => {
  const { t } = useTranslation();

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-[60] bg-background/90 backdrop-blur-xl flex flex-col items-center justify-center px-6"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.92, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.92, y: 20, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            className="w-full max-w-sm flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={onClose}
              className="self-end mb-4 w-9 h-9 rounded-full glass-strong flex items-center justify-center text-foreground"
              aria-label={t('common.close')}
            >
              <X className="w-4 h-4" />
            </button>

            <p className="text-[10px] font-mono-data uppercase tracking-[0.28em] text-accent mb-1">{t('passportQr.title')}</p>
            <h2 className="text-lg font-display font-bold text-foreground mb-6 flex items-center gap-2">
              <span>{tierIcon}</span> {memberName || t('passportQr.member')}
            </h2>

            <CountdownCode
              active={open}
              mint={issueToken}
              onMinted={() => haptic('light')}
            />

            <div className="mt-2 text-center">
              <p className="text-sm text-muted-foreground mt-2 max-w-[260px] mx-auto leading-relaxed">
                {t('passportQr.instruction')}
              </p>
              <StaffCard className="mt-5" />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default PassportQR;
