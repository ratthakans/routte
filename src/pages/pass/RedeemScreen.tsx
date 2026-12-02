// The Dynamic Redeem Screen. A one-time code (90 s) from pass_redeem_start, shown full-screen
// with things that only move on a live phone — a ticking clock to the hundredth, a sweeping
// ring, drifting stripes — so a screenshot or a screen recording of an old code is obvious
// to staff. The guest slides to confirm while staff watch; that calls pass_redeem_confirm.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { Check, ChevronsRight, Loader2, X } from 'lucide-react';
import { redeemConfirm, redeemStart, thb, trackPass as track, type PassStop } from '@/lib/pass';

type Phase = 'starting' | 'live' | 'expired' | 'confirming' | 'done' | 'error';
const TTL_MS = 90_000;

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

const LiveClock = () => {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let raf = 0;
    const tick = () => { setNow(new Date()); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <span className="font-mono-data tabular-nums">
      {pad(now.getHours())}:{pad(now.getMinutes())}:{pad(now.getSeconds())}
      <span className="text-accent">.{pad(Math.floor(now.getMilliseconds() / 10))}</span>
    </span>
  );
};

const SlideToConfirm = ({ label, disabled, onConfirm }: { label: string; disabled: boolean; onConfirm: () => void }) => {
  const track_ = useRef<HTMLDivElement>(null);
  const [x, setX] = useState(0);
  const drag = useRef<{ startX: number; startPos: number } | null>(null);
  const KNOB = 56;
  const max = () => Math.max(0, (track_.current?.clientWidth ?? 280) - KNOB - 8);

  const down = (e: ReactPointerEvent) => {
    if (disabled) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { startX: e.clientX, startPos: x };
  };
  const move = (e: ReactPointerEvent) => {
    if (!drag.current) return;
    setX(Math.min(max(), Math.max(0, drag.current.startPos + e.clientX - drag.current.startX)));
  };
  const up = () => {
    if (!drag.current) return;
    drag.current = null;
    if (x >= max() * 0.92) { setX(max()); onConfirm(); } else setX(0);
  };
  const key = (e: ReactKeyboardEvent) => { if (!disabled && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onConfirm(); } };
  useEffect(() => { if (disabled) setX(0); }, [disabled]);

  return (
    <div ref={track_} className={`relative h-16 rounded-full border border-accent/40 bg-accent/10 overflow-hidden select-none touch-none ${disabled ? 'opacity-50' : ''}`}>
      <div className="absolute inset-y-0 left-0 bg-gradient-accent opacity-30" style={{ width: x + KNOB + 4 }} />
      <p className="absolute inset-0 flex items-center justify-center text-sm font-bold tracking-wide pl-10 pointer-events-none">{label}</p>
      <div role="button" tabIndex={disabled ? -1 : 0} aria-label={label} aria-disabled={disabled}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key}
        className="absolute top-1 left-1 w-14 h-14 rounded-full bg-gradient-accent text-accent-foreground flex items-center justify-center shadow-lg cursor-grab active:cursor-grabbing"
        style={{ transform: `translateX(${x}px)`, transition: drag.current ? 'none' : 'transform 180ms ease-out' }}>
        <ChevronsRight className="w-6 h-6" />
      </div>
    </div>
  );
};

const RedeemScreen = ({ token, stop, onClose, onDone }: { token: string; stop: PassStop; onClose: () => void; onDone: () => void }) => {
  const { t } = useTranslation();
  const [phase, setPhase] = useState<Phase>('starting');
  const [code, setCode] = useState('');
  const [expiresAt, setExpiresAt] = useState(0);
  const [msLeft, setMsLeft] = useState(TTL_MS);
  const [errKey, setErrKey] = useState<'failedStart' | 'failedConfirm' | 'alreadyRedeemed' | null>(null);

  const start = useCallback(async () => {
    setPhase('starting'); setErrKey(null);
    const r = await redeemStart(token, stop.id);
    if (!r.ok) { setErrKey('reason' in r && r.reason === 'already_redeemed' ? 'alreadyRedeemed' : 'failedStart'); setPhase('error'); return; }
    setCode(r.data.code); setExpiresAt(r.data.expiresAt); setMsLeft(Math.max(0, r.data.expiresAt - Date.now())); setPhase('live');
    track('pass_redeem_started', { stop: stop.position });
  }, [token, stop.id, stop.position]);

  useEffect(() => { start(); }, [start]);

  // Countdown on the device clock against the server's expiry.
  useEffect(() => {
    if (phase !== 'live') return;
    const id = window.setInterval(() => {
      const left = expiresAt - Date.now();
      setMsLeft(Math.max(0, left));
      if (left <= 0) setPhase('expired');
    }, 100);
    return () => window.clearInterval(id);
  }, [phase, expiresAt]);

  const confirm = async () => {
    if (phase !== 'live') return;
    setPhase('confirming');
    const r = await redeemConfirm(token, stop.id, code);
    if (r.ok) { setPhase('done'); track('pass_redeemed', { stop: stop.position }); return; }
    const reason = 'reason' in r ? r.reason : '';
    setErrKey(reason === 'already_redeemed' ? 'alreadyRedeemed' : 'failedConfirm');
    setPhase(reason === 'expired' ? 'expired' : 'error');
  };

  const frac = Math.max(0, Math.min(1, msLeft / TTL_MS));
  const secs = Math.ceil(msLeft / 1000);
  const R = 118; const C = 2 * Math.PI * R;

  return (
    <div className="fixed inset-0 z-50 bg-background text-foreground overflow-y-auto" role="dialog" aria-modal="true" aria-label={t('pass.redeem.title')}>
      <style>{`
        @keyframes pass-drift { from { background-position: 0 0; } to { background-position: 160px 0; } }
        @keyframes pass-sweep { to { transform: rotate(360deg); } }
        @keyframes pass-pulse { 0%,100% { opacity: .55; } 50% { opacity: 1; } }
        @media (prefers-reduced-motion: reduce) { .pass-anim { animation: none !important; } }
      `}</style>
      <div className="pass-anim absolute inset-0 opacity-[0.12] pointer-events-none"
        style={{ backgroundImage: 'repeating-linear-gradient(115deg, hsl(var(--accent)) 0 18px, transparent 18px 80px)', animation: 'pass-drift 3.2s linear infinite' }} />
      <div className="relative max-w-md mx-auto min-h-full px-6 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] flex flex-col">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-[11px] font-mono-data font-bold tracking-[0.2em] text-accent">
            <span className="pass-anim w-2 h-2 rounded-full bg-accent" style={{ animation: 'pass-pulse 1s ease-in-out infinite' }} /> {t('pass.redeem.live')} · <LiveClock />
          </span>
          <button onClick={onClose} aria-label={t('pass.common.close')} className="w-10 h-10 rounded-full border border-border surface-2 flex items-center justify-center"><X className="w-4 h-4" /></button>
        </div>

        <div className="mt-6 text-center">
          <p className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-muted-foreground">{t('pass.redeem.forStaff')}</p>
          <h2 className="mt-2 text-2xl font-display font-bold leading-tight text-balance">{stop.title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{stop.placeName}</p>
          <div className="mt-4 mx-auto max-w-xs rounded-2xl border border-accent/40 bg-accent/10 px-4 py-3">
            <p className="text-sm font-semibold">{stop.menu}</p>
            <p className="mt-0.5 text-[12px] font-mono-data text-muted-foreground tabular-nums">{thb(stop.storeValue)}</p>
          </div>
        </div>

        <div className="mt-6 flex-1 flex flex-col items-center justify-center">
          {phase === 'starting' && <Loader2 className="w-8 h-8 animate-spin text-accent" />}

          {(phase === 'live' || phase === 'confirming' || phase === 'expired') && (
            <div className="relative w-[272px] h-[272px] flex items-center justify-center">
              <svg viewBox="0 0 272 272" className="absolute inset-0 -rotate-90" aria-hidden>
                <circle cx="136" cy="136" r={R} fill="none" stroke="hsl(var(--border))" strokeWidth="8" />
                <circle cx="136" cy="136" r={R} fill="none" stroke="hsl(var(--accent))" strokeWidth="8" strokeLinecap="round"
                  strokeDasharray={C} strokeDashoffset={C * (1 - frac)} style={{ transition: 'stroke-dashoffset 120ms linear' }} />
              </svg>
              {phase !== 'expired' && (
                <div className="pass-anim absolute inset-3 rounded-full" aria-hidden
                  style={{ background: 'conic-gradient(from 0deg, transparent 0 80%, hsl(var(--accent) / 0.5) 100%)', animation: 'pass-sweep 1.6s linear infinite', mask: 'radial-gradient(circle, transparent 62%, #000 63%)', WebkitMask: 'radial-gradient(circle, transparent 62%, #000 63%)' }} />
              )}
              <div className="text-center">
                {phase === 'expired' ? (
                  <p className="text-lg font-display font-bold text-destructive max-w-[10rem]">{t('pass.redeem.expired')}</p>
                ) : (
                  <>
                    <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-muted-foreground">{t('pass.redeem.oneTime')}</p>
                    <p className="mt-1 font-mono-data font-bold text-[44px] leading-none tracking-[0.12em] tabular-nums pass-anim" style={{ animation: 'pass-pulse 1.6s ease-in-out infinite' }}>{code}</p>
                    <p className="mt-3 text-sm font-mono-data tabular-nums text-accent">{t('pass.redeem.expiresIn', { s: secs })}</p>
                  </>
                )}
              </div>
            </div>
          )}

          {phase === 'done' && (
            <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-center">
              <div className="mx-auto w-24 h-24 rounded-full bg-gradient-accent text-accent-foreground flex items-center justify-center"><Check className="w-12 h-12" /></div>
              <p className="mt-5 text-2xl font-display font-bold">{t('pass.redeem.done')}</p>
              <p className="mt-1 text-sm text-muted-foreground">{t('pass.redeem.doneBody', { menu: stop.menu })}</p>
            </motion.div>
          )}

          {phase === 'error' && <p role="alert" className="text-center text-sm text-destructive max-w-xs">{t(`pass.redeem.${errKey ?? 'failedStart'}`)}</p>}
        </div>

        <div className="mt-6 space-y-3">
          {(phase === 'live' || phase === 'confirming') && (
            <>
              <SlideToConfirm label={t('pass.redeem.slide')} disabled={phase === 'confirming'} onConfirm={confirm} />
              <p className="text-center text-[12px] text-muted-foreground">{t('pass.redeem.slideHint')}</p>
            </>
          )}
          {(phase === 'expired' || (phase === 'error' && errKey !== 'alreadyRedeemed')) && (
            <button onClick={start} className="w-full h-14 rounded-2xl bg-gradient-accent text-accent-foreground font-bold">{t('pass.redeem.getNew')}</button>
          )}
          {(phase === 'done' || errKey === 'alreadyRedeemed') && (
            <button onClick={phase === 'done' ? onDone : onClose} className="w-full h-14 rounded-2xl bg-gradient-accent text-accent-foreground font-bold">{t('pass.redeem.continue')}</button>
          )}
        </div>
      </div>
    </div>
  );
};

export default RedeemScreen;
