// The Dynamic Redeem Screen. A one-time code (90 s) from pass_redeem_start, shown full-screen
// with things that only move on a live phone — a ticking clock to the hundredth, a sweeping
// ring, drifting stripes — so a screenshot or a screen recording of an old code is obvious
// to staff. The guest slides to confirm while staff watch; that calls pass_redeem_confirm.
//
// Before a code exists the guest must say they are with staff (a code is burned the moment
// it is issued, and six issues in ten minutes lock the stop). Any state without a live code
// drops the LIVE label and the "show this to staff" line.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { AlertTriangle, Check, ChevronsRight, Loader2, X } from 'lucide-react';
import { redeemConfirm, redeemStart, thb, trackPass, type PassErrorCode, type PassStop } from '@/lib/pass';

type Phase = 'ready' | 'starting' | 'live' | 'expired' | 'confirming' | 'done' | 'error';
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
  const trackRef = useRef<HTMLDivElement>(null);
  const [x, setX] = useState(0);
  const drag = useRef<{ startX: number; startPos: number } | null>(null);
  const KNOB = 56;
  const max = () => Math.max(0, (trackRef.current?.clientWidth ?? 280) - KNOB - 8);
  const down = (e: ReactPointerEvent) => {
    if (disabled) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { startX: e.clientX, startPos: x };
  };
  const move = (e: ReactPointerEvent) => { if (drag.current) setX(Math.min(max(), Math.max(0, drag.current.startPos + e.clientX - drag.current.startX))); };
  const up = () => {
    if (!drag.current) return;
    drag.current = null;
    if (x >= max() * 0.92) { setX(max()); onConfirm(); } else setX(0);
  };
  const key = (e: ReactKeyboardEvent) => { if (!disabled && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onConfirm(); } };
  useEffect(() => { if (disabled) setX(0); }, [disabled]);
  return (
    <div ref={trackRef} className={`relative h-16 rounded-full border border-accent/40 bg-accent/10 overflow-hidden select-none touch-none ${disabled ? 'opacity-50' : ''}`}>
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
  const [phase, setPhase] = useState<Phase>('ready');
  const [code, setCode] = useState('');
  const [expiresAt, setExpiresAt] = useState(0);
  const [msLeft, setMsLeft] = useState(TTL_MS);
  const [err, setErr] = useState<PassErrorCode | null>(null);

  const start = useCallback(async () => {
    setPhase('starting'); setErr(null);
    const r = await redeemStart(token, stop.id);
    if (!r.ok) { setErr(r.code ?? 'unknown'); setPhase('error'); return; }
    setCode(r.data!.code); setExpiresAt(r.data!.expiresAt); setMsLeft(Math.max(0, r.data!.expiresAt - Date.now())); setPhase('live');
    trackPass('pass_redeem_started', { stop: stop.position });
  }, [token, stop.id, stop.position]);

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
    if (r.ok) { setPhase('done'); trackPass('pass_redeemed', { stop: stop.position }); return; }
    setErr(r.code ?? 'unknown');
    setPhase((r.code ?? 'unknown') === 'code_invalid_or_expired' || (r.code ?? 'unknown') === 'expired' ? 'expired' : 'error');
  };

  const frac = Math.max(0, Math.min(1, msLeft / TTL_MS));
  const secs = Math.ceil(msLeft / 1000);
  const R = 118; const C = 2 * Math.PI * R;
  const isLive = phase === 'live' || phase === 'confirming';
  // After these errors a new code would be refused too, so don't offer one.
  const retryable = err === 'network' || err === 'code_invalid_or_expired';

  return (
    <div className="fixed inset-0 z-50 bg-background text-foreground overflow-y-auto" role="dialog" aria-modal="true" aria-label={t('pass.redeem.title')}>
      <style>{`
        @keyframes pass-drift { from { background-position: 0 0; } to { background-position: 88.27px 0; } }
        @keyframes pass-sweep { to { transform: rotate(360deg); } }
        @keyframes pass-pulse { 0%,100% { opacity: .55; } 50% { opacity: 1; } }
        @media (prefers-reduced-motion: reduce) { .pass-anim { animation: none !important; } }
      `}</style>
      {isLive && (
        <div className="pass-anim absolute inset-0 opacity-[0.12] pointer-events-none"
          style={{ backgroundImage: 'repeating-linear-gradient(115deg, hsl(var(--accent)) 0 18px, transparent 18px 80px)', backgroundSize: '88.27px 100%', animation: 'pass-drift 3.2s linear infinite' }} />
      )}
      <div className="relative max-w-md mx-auto min-h-full px-6 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] flex flex-col">
        <div className="flex items-center justify-between min-h-11">
          {isLive ? (
            <span className="inline-flex items-center gap-2 text-xs font-mono-data font-bold tracking-[0.2em] text-accent">
              <span className="pass-anim w-2 h-2 rounded-full bg-accent" style={{ animation: 'pass-pulse 1s ease-in-out infinite' }} /> {t('pass.redeem.live')} · <LiveClock />
            </span>
          ) : <span />}
          <button onClick={onClose} aria-label={t('pass.common.close')} className="w-11 h-11 rounded-full border border-border surface-2 flex items-center justify-center"><X className="w-4 h-4" /></button>
        </div>

        <div className="mt-6 text-center">
          {isLive && <p className="text-xs font-mono-data uppercase tracking-[0.2em] text-muted-foreground">{t('pass.redeem.forStaff')}</p>}
          <h2 className="mt-2 text-2xl font-display font-bold leading-tight text-balance">{stop.title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{stop.venue}</p>
          <div className="mt-4 mx-auto max-w-xs rounded-2xl border border-accent/40 bg-accent/10 px-4 py-3">
            <p className="text-lg font-semibold leading-snug">{stop.menu}</p>
            <p className="mt-0.5 text-sm font-mono-data text-muted-foreground tabular-nums">{thb(stop.storeValueSatang)}</p>
          </div>
        </div>

        <div className="mt-6 flex-1 flex flex-col items-center justify-center">
          {phase === 'ready' && (
            <div className="text-center max-w-xs">
              <h3 className="text-xl font-display font-bold">{t('pass.redeem.readyTitle')}</h3>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{t('pass.redeem.readyBody')}</p>
            </div>
          )}
          {phase === 'starting' && <Loader2 className="w-8 h-8 animate-spin text-accent" />}

          {(isLive || phase === 'expired') && (
            <div className="relative w-[272px] h-[272px] flex items-center justify-center">
              <svg viewBox="0 0 272 272" className="absolute inset-0 -rotate-90" aria-hidden>
                <circle cx="136" cy="136" r={R} fill="none" stroke="hsl(var(--border))" strokeWidth="8" />
                {phase !== 'expired' && <circle cx="136" cy="136" r={R} fill="none" stroke="hsl(var(--accent))" strokeWidth="8" strokeLinecap="round"
                  strokeDasharray={C} strokeDashoffset={C * (1 - frac)} style={{ transition: 'stroke-dashoffset 120ms linear' }} />}
              </svg>
              {phase !== 'expired' && (
                <div className="pass-anim absolute inset-3 rounded-full" aria-hidden
                  style={{ background: 'conic-gradient(from 0deg, transparent 0 80%, hsl(var(--accent) / 0.5) 100%)', animation: 'pass-sweep 1.6s linear infinite', mask: 'radial-gradient(circle, transparent 62%, #000 63%)', WebkitMask: 'radial-gradient(circle, transparent 62%, #000 63%)' }} />
              )}
              <div className="text-center px-6">
                {phase === 'expired' ? (
                  <>
                    <AlertTriangle className="w-8 h-8 mx-auto text-red-300" />
                    <p className="mt-2 text-lg font-display font-bold text-red-300">{t('pass.err.expired_code')}</p>
                  </>
                ) : (
                  <>
                    <p className="text-xs font-mono-data uppercase tracking-[0.2em] text-muted-foreground">{t('pass.redeem.oneTime')}</p>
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
              <p className="mt-1 text-base text-muted-foreground">{t('pass.redeem.doneBody', { menu: stop.menu })}</p>
            </motion.div>
          )}

          {phase === 'error' && (
            <div role="alert" className="text-center max-w-xs">
              <AlertTriangle className="w-8 h-8 mx-auto text-red-300" />
              <p className="mt-3 text-base text-red-300">{t(`pass.err.${err ?? 'unknown'}`)}</p>
            </div>
          )}
        </div>

        <div className="mt-6 space-y-3">
          {phase === 'ready' && (
            <>
              <button onClick={start} className="w-full h-14 rounded-2xl bg-gradient-accent text-accent-foreground font-bold">{t('pass.redeem.readyYes')}</button>
              <button onClick={onClose} className="w-full h-12 rounded-2xl border border-border surface-2 text-sm font-bold">{t('pass.redeem.readyNo')}</button>
            </>
          )}
          {isLive && (
            <>
              <SlideToConfirm label={t('pass.redeem.slide')} disabled={phase === 'confirming'} onConfirm={confirm} />
              <p className="text-center text-sm text-muted-foreground">{t('pass.redeem.slideHint')}</p>
            </>
          )}
          {(phase === 'expired' || (phase === 'error' && retryable)) && (
            <button onClick={start} className="w-full h-14 rounded-2xl bg-gradient-accent text-accent-foreground font-bold">{t('pass.redeem.getNew')}</button>
          )}
          {(phase === 'done' || (phase === 'error' && !retryable)) && (
            <button onClick={phase === 'done' || err === 'already_redeemed' ? onDone : onClose} className="w-full h-14 rounded-2xl bg-gradient-accent text-accent-foreground font-bold">{t('pass.redeem.continue')}</button>
          )}
        </div>
      </div>
    </div>
  );
};

export default RedeemScreen;
