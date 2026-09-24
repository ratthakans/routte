import { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { QRCodeSVG } from 'qrcode.react';
import { Loader2, RefreshCw, X } from 'lucide-react';
import { issueToken } from '@/lib/passport';
import { haptic } from '@/lib/haptic';

const WINDOW_SEC = 60;

interface Props {
  open: boolean;
  onClose: () => void;
  tierIcon: string;
  memberName: string;
}

/**
 * The dynamic passport QR a merchant scans. The token is single-use with a 60s
 * TTL (minted server-side); we refresh it automatically as it expires so a
 * screenshot is worthless the moment it's used or the window lapses.
 */
const PassportQR = ({ open, onClose, tierIcon, memberName }: Props) => {
  const { t } = useTranslation();
  const [token, setToken] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState(0);
  const [remaining, setRemaining] = useState(WINDOW_SEC);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval>>();

  const mint = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await issueToken();
    setLoading(false);
    if ('error' in res) {
      setError(
        res.error === 'rate_limited'
          ? t('passportQr.rateLimited')
          : res.error === 'unauthenticated'
          ? t('passportQr.signInAgain')
          // Offline is the common case at a counter, and it needs different
          // advice than a server fault: ask the venue for wifi, don't retry.
          : !navigator.onLine
          ? t('passportQr.offline')
          : t('passportQr.failed'),
      );
      setToken(null);
      return;
    }
    setToken(res.token);
    setExpiresAt(res.expiresAt);
    haptic('light');
  }, []);

  // Mint on open, clear on close.
  useEffect(() => {
    if (open) mint();
    else {
      setToken(null);
      setError(null);
    }
  }, [open, mint]);

  // Countdown + auto-refresh when the window lapses.
  useEffect(() => {
    if (!open || !expiresAt) return;
    const tick = () => {
      const secs = Math.max(0, Math.round((expiresAt - Date.now()) / 1000));
      setRemaining(secs);
      if (secs <= 0) mint();
    };
    tick();
    timer.current = setInterval(tick, 250);
    return () => clearInterval(timer.current);
  }, [open, expiresAt, mint]);

  const progress = Math.max(0, Math.min(1, remaining / WINDOW_SEC));
  const R = 136;
  const C = 2 * Math.PI * R;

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

            {/* QR + countdown ring */}
            <div className="relative w-[304px] h-[304px] max-w-full flex items-center justify-center">
              <svg className="absolute inset-0 -rotate-90" width="304" height="304" viewBox="0 0 304 304">
                <circle cx="152" cy="152" r={R} fill="none" stroke="hsl(var(--border))" strokeWidth="6" />
                <circle
                  cx="152" cy="152" r={R} fill="none"
                  stroke="hsl(var(--accent))" strokeWidth="6" strokeLinecap="round"
                  strokeDasharray={C}
                  strokeDashoffset={C * (1 - progress)}
                  style={{ transition: 'stroke-dashoffset 0.25s linear' }}
                />
              </svg>

              <div className="w-[228px] h-[228px] rounded-2xl bg-white flex items-center justify-center overflow-hidden">
                {token && !error ? (
                  <QRCodeSVG value={`routte:redeem:${token}`} size={204} level="M" includeMargin={false} />
                ) : error ? (
                  <div className="text-center px-5">
                    <p className="text-xs text-neutral-600 mb-3">{error}</p>
                    <button
                      onClick={mint}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-accent text-accent-foreground text-[11px] font-bold"
                    >
                      <RefreshCw className="w-3 h-3" /> {t('common.retry')}
                    </button>
                  </div>
                ) : (
                  <Loader2 className="w-6 h-6 animate-spin text-neutral-400" />
                )}
              </div>
            </div>

            <div className="mt-6 text-center">
              {token && !error && (
                <p className="text-[11px] font-mono-data text-muted-foreground">
                  {t('passportQr.refreshesIn')} <span className="text-accent font-bold tabular-nums">{t('passport.qr.secondsShort', { n: remaining })}</span>
                </p>
              )}
              <p className="text-sm text-muted-foreground mt-2 max-w-[260px] mx-auto leading-relaxed">
                {t('passportQr.instruction')}
              </p>

              {/* Deliberately not translated, and deliberately Thai-first: this
                  line is for the person behind the counter, not the member
                  holding the phone. Every venue on Routte is in Thailand, so a
                  visitor running the app in English still needs the staff line
                  to be readable by Thai staff. The English under it is for the
                  venues that have foreign staff. */}
              <div className="mt-5 rounded-2xl border border-accent/30 bg-accent/10 px-4 py-3 max-w-[300px] mx-auto">
                <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent mb-1.5">
                  สำหรับพนักงาน · FOR STAFF
                </p>
                <p className="text-[13px] font-semibold text-foreground leading-snug">
                  สแกนรหัสนี้ในแอป Routte Merchant เพื่อใช้สิทธิ์ลูกค้า
                </p>
                <p className="text-[11px] text-muted-foreground leading-snug mt-1">
                  Scan this in the Routte Merchant app to apply the member’s perk.
                </p>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default PassportQR;
