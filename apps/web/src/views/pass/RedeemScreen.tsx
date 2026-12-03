'use client';
// Redeeming a stop, in three steps: the guest confirms they are with staff, slides to confirm while
// the staff watch (pass_redeem), then shows them the live proof screen (RedeemProof).
//
// A refused or offline attempt shows no LIVE label and no "for staff" card (docs/ui-rules.md, States).
import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ChevronsRight, Loader2, X } from 'lucide-react';
import RedeemSuccess, { type RedemptionWin } from '@/shared/redeem/RedeemSuccess';
import { fetchWallet, redeemStop, thb, trackGuestPass, type PassErrorCode, type PassStop } from '@/lib/pass';
import RedeemProof from './RedeemProof';
import { useLang } from './useLang';

/** After these, another try would be refused too: show the reason and a way out. */
const FATAL: PassErrorCode[] = ['not_paid', 'expired', 'wrong_stop', 'already_redeemed', 'not_found'];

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

type Stage = 'ask' | 'slide' | 'confirming' | 'done';

const RedeemScreen = ({ token, passRef, stop, total, shareUrl, onClose, onDone }: { token: string; passRef: string | null; stop: PassStop; total: number; shareUrl: string; onClose: () => void; onDone: () => void }) => {
  const { t } = useTranslation();
  const lang = useLang();
  const [stage, setStage] = useState<Stage>('ask');
  const [fatal, setFatal] = useState<PassErrorCode | null>(null);
  const [notice, setNotice] = useState<PassErrorCode | null>(null);
  const [proof, setProof] = useState<{ redeemedAt: number; offset: number } | null>(null);
  const [win, setWin] = useState<RedemptionWin | null>(null);
  const busy = useRef(false);
  const unanswered = useRef(false);   // a slide went out and no answer came back

  // Keep the screen on while staff are looking at it. Re-acquired when the tab returns.
  useEffect(() => {
    type Lock = { release: () => Promise<void> };
    const wl = (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<Lock> } }).wakeLock;
    if (!wl) return;
    let lock: Lock | null = null;
    let off = false;
    const acquire = () => { wl.request('screen').then((l) => { if (off) l.release().catch(() => {}); else lock = l; }).catch(() => { /* denied or low battery */ }); };
    acquire();
    const onVis = () => { if (document.visibilityState === 'visible') acquire(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { off = true; document.removeEventListener('visibilitychange', onVis); lock?.release().catch(() => {}); };
  }, []);

  const start = () => { trackGuestPass('pass_redeem_started', { stop: stop.position }, token); setStage('slide'); };

  const succeed = (redeemedAt: number, offset: number) => {
    trackGuestPass('pass_redeemed', { stop: stop.position }, token);
    setNotice(null); setProof({ redeemedAt, offset }); setStage('done');
  };

  const confirm = async () => {
    if (busy.current) return;
    busy.current = true;
    setStage('confirming'); setNotice(null);
    const r = await redeemStop(token, stop.id);
    busy.current = false;
    if (r.ok) { succeed(r.data!.redeemedAt, r.data!.redeemedAt - Date.now()); return; }
    const code = r.code ?? 'unknown';
    trackGuestPass('pass_redeem_failed', { stop: stop.position, step: 'confirm', reason: code }, token);
    // The stop was spent by an earlier slide whose answer got lost: the guest still needs the proof,
    // stamped with the real redemption time.
    if (code === 'already_redeemed' && unanswered.current) {
      const w = await fetchWallet(token, lang).catch(() => null);
      const at = Date.parse(w?.data?.route.stops.find((s) => s.id === stop.id)?.redeemedAt ?? '');
      if (Number.isFinite(at)) { succeed(at, 0); return; }
      setNotice('network'); setStage('slide'); return;
    }
    if (code === 'network' || code === 'unknown') unanswered.current = true;
    if (FATAL.includes(code)) setFatal(code); else setNotice(code);
    setStage('slide');
  };

  const sliding = stage === 'slide' || stage === 'confirming';
  const done = stage === 'done';
  // Leaving the proof screen offers the share sheet first, so it never covers what staff are checking.
  const leave = () => { if (!win) setWin({ n: stop.position, total, menu: stop.menu, venue: stop.venue }); };
  return (
    <div className="fixed inset-0 z-50 bg-background text-foreground overflow-y-auto" role="dialog" aria-modal="true" aria-label={t('pass.redeem.title')}>
      <div className="relative max-w-md mx-auto min-h-full px-6 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] flex flex-col">
        <div className="flex items-center justify-between min-h-11">
          {done ? (
            <span className="inline-flex items-center gap-2 text-xs font-mono-data font-bold tracking-[0.2em] text-accent">
              <span className="w-2 h-2 rounded-full bg-accent animate-pulse" /> {t('pass.redeem.live')}
            </span>
          ) : <span />}
          <button onClick={done ? leave : fatal === 'already_redeemed' ? onDone : onClose} aria-label={t('pass.common.close')} className="w-11 h-11 rounded-full border border-border surface-2 flex items-center justify-center"><X className="w-4 h-4" /></button>
        </div>

        {!done && (
          <div className="mt-4 text-center">
            <h2 className="text-2xl font-display font-bold leading-tight text-balance">{stop.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{stop.venue}</p>
            <div className="mt-4 mx-auto max-w-xs rounded-2xl border border-accent/40 bg-accent/10 px-4 py-3">
              <p className="text-lg font-semibold leading-snug">{stop.menu}</p>
              <p className="mt-0.5 text-sm font-mono-data text-muted-foreground tabular-nums">{thb(stop.storeValueSatang)}</p>
            </div>
          </div>
        )}

        <div className="mt-4 flex-1 flex flex-col items-center justify-center text-center">
          {stage === 'ask' && !fatal && (
            <div className="max-w-xs">
              <h3 className="text-xl font-display font-bold">{t('pass.redeem.readyTitle')}</h3>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{t('pass.redeem.readyBody')}</p>
            </div>
          )}

          {fatal && (
            <div role="alert" className="max-w-xs">
              <AlertTriangle className="w-8 h-8 mx-auto text-red-300" />
              <p className="mt-3 text-base text-red-300">{t(`pass.err.${fatal}`)}</p>
            </div>
          )}

          {sliding && !fatal && (
            <div className="max-w-xs">
              {stage === 'confirming'
                ? <Loader2 className="w-8 h-8 mx-auto animate-spin text-accent" aria-label={t('pass.redeem.confirming')} />
                : <p className="text-lg font-semibold leading-snug">{t('pass.redeem.slideTitle')}</p>}
              {notice && <p role="alert" className="mt-3 text-sm text-red-300">{notice === 'network' ? t('pass.redeem.failedConfirm') : t(`pass.err.${notice}`)}</p>}
            </div>
          )}

          {done && proof && <RedeemProof stop={stop} total={total} redeemedAt={proof.redeemedAt} offset={proof.offset} />}
        </div>

        <div className="mt-6 space-y-3">
          {stage === 'ask' && !fatal && (
            <>
              <button onClick={start} className="w-full h-14 rounded-2xl bg-gradient-accent text-accent-foreground font-bold">{t('pass.redeem.readyYes')}</button>
              <button onClick={onClose} className="w-full h-12 rounded-2xl border border-border surface-2 text-sm font-bold">{t('pass.redeem.readyNo')}</button>
            </>
          )}
          {sliding && !fatal && (
            <>
              <SlideToConfirm label={t('pass.redeem.slide')} disabled={stage === 'confirming'} onConfirm={confirm} />
              <p className="text-center text-sm text-muted-foreground">{t('pass.redeem.slideHint')}</p>
            </>
          )}
          {(fatal || done) && (
            <button onClick={done ? leave : fatal === 'already_redeemed' ? onDone : onClose} className="w-full h-14 rounded-2xl bg-gradient-accent text-accent-foreground font-bold">{t('pass.redeem.continue')}</button>
          )}
        </div>
      </div>
      {passRef && !done && (
        <p className="max-w-md mx-auto px-6 pb-6 text-center text-xs text-muted-foreground">
          {t('pass.redeem.refFallback')} <span className="font-mono-data font-bold text-foreground select-all">{passRef}</span>
        </p>
      )}
      <RedeemSuccess win={win} onClose={onDone} shareUrl={shareUrl} />
    </div>
  );
};

export default RedeemScreen;
