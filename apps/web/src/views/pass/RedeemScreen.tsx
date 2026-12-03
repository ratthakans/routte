'use client';
// The Dynamic Redeem Screen. Before a code exists the guest confirms they are with staff (a code
// is spent the moment it is issued; six in ten minutes lock the stop). Then the shared
// CountdownCode mints a one-time code (pass_redeem_start) and shows it with a countdown ring;
// the guest slides to confirm while staff watch (pass_redeem_confirm).
//
// Any state without a live code — starting, expired, offline, a refused stop — shows no LIVE
// label and no "for staff" card (docs/ui-rules.md, States).
import { useCallback, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Check, ChevronsRight, X } from 'lucide-react';
import CountdownCode, { type MintResult } from '@/shared/redeem/CountdownCode';
import StaffCard from '@/shared/redeem/StaffCard';
import RedeemSuccess, { type RedemptionWin } from '@/shared/redeem/RedeemSuccess';
import { redeemConfirm, redeemStart, thb, trackGuestPass, type PassErrorCode, type PassStop } from '@/lib/pass';
import PassCode from './PassCode';

/** After these, another code would be refused too: show the reason and a way out, not a retry. */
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

type Stage = 'ask' | 'code' | 'confirming' | 'done';

const RedeemScreen = ({ token, passRef, stop, total, shareUrl, onClose, onDone }: { token: string; passRef: string | null; stop: PassStop; total: number; shareUrl: string; onClose: () => void; onDone: () => void }) => {
  const { t } = useTranslation();
  const [stage, setStage] = useState<Stage>('ask');
  const [live, setLive] = useState(false);          // a code is on screen right now
  const [fatal, setFatal] = useState<PassErrorCode | null>(null);
  const [notice, setNotice] = useState<PassErrorCode | null>(null);
  const [epoch, setEpoch] = useState(0);            // remounting CountdownCode mints a fresh code
  const [win, setWin] = useState<RedemptionWin | null>(null);
  const codeRef = useRef('');

  // Keep the screen on while the code is up: a dimming phone mid-counter is the failure staff see. Re-acquired when the tab returns.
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

  const mint = useCallback(async (): Promise<MintResult> => {
    const r = await redeemStart(token, stop.id);
    if (r.ok) { setNotice(null); trackGuestPass('pass_redeem_started', { stop: stop.position }, token); return { token: r.data!.code, expiresAt: r.data!.expiresAt }; }
    const code = r.code ?? 'unknown';
    trackGuestPass('pass_redeem_failed', { stop: stop.position, step: 'code', reason: code }, token);
    if (FATAL.includes(code)) setFatal(code);
    return { error: code === 'too_many' ? 'rate_limited' : code === 'network' ? 'offline' : 'failed' };
  }, [token, stop.id, stop.position]);

  const confirm = async () => {
    if (stage !== 'code' || !codeRef.current) return;
    setStage('confirming');
    const r = await redeemConfirm(token, stop.id, codeRef.current);
    if (r.ok) {
      trackGuestPass('pass_redeemed', { stop: stop.position }, token);
      setStage('done');
      setWin({ n: stop.position, total, menu: stop.menu, venue: stop.venue });
      return;
    }
    const code = r.code ?? 'unknown';
    trackGuestPass('pass_redeem_failed', { stop: stop.position, step: 'confirm', reason: code }, token);
    if (FATAL.includes(code)) { setFatal(code); setStage('code'); return; }
    // The code lapsed (or the signal dropped): say so and mint a fresh one.
    setNotice(code); setStage('code'); setEpoch((n) => n + 1);
  };

  const showCode = stage === 'code' || stage === 'confirming';
  return (
    <div className="fixed inset-0 z-50 bg-background text-foreground overflow-y-auto" role="dialog" aria-modal="true" aria-label={t('pass.redeem.title')}>
      <div className="relative max-w-md mx-auto min-h-full px-6 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] flex flex-col">
        <div className="flex items-center justify-between min-h-11">
          {live && showCode && !fatal ? (
            <span className="inline-flex items-center gap-2 text-xs font-mono-data font-bold tracking-[0.2em] text-accent">
              <span className="w-2 h-2 rounded-full bg-accent animate-pulse" /> {t('pass.redeem.live')}
            </span>
          ) : <span />}
          <button onClick={onClose} aria-label={t('pass.common.close')} className="w-11 h-11 rounded-full border border-border surface-2 flex items-center justify-center"><X className="w-4 h-4" /></button>
        </div>

        <div className="mt-4 text-center">
          <h2 className="text-2xl font-display font-bold leading-tight text-balance">{stop.title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{stop.venue}</p>
          <div className="mt-4 mx-auto max-w-xs rounded-2xl border border-accent/40 bg-accent/10 px-4 py-3">
            <p className="text-lg font-semibold leading-snug">{stop.menu}</p>
            <p className="mt-0.5 text-sm font-mono-data text-muted-foreground tabular-nums">{thb(stop.storeValueSatang)}</p>
          </div>
        </div>

        <div className="mt-6 flex-1 flex flex-col items-center justify-center text-center">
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

          {showCode && !fatal && (
            <>
              <CountdownCode
                key={epoch}
                active
                windowSec={90}
                mint={mint}
                retryLabel={t('pass.redeem.getNew')}
                renderCode={(code) => { codeRef.current = code; return <PassCode code={code} onLive={setLive} />; }}
              />
              {notice && <p role="alert" className="mt-3 text-sm text-red-300">{t(`pass.err.${notice}`)}</p>}
              {live && <StaffCard className="mt-5"
                th={`ดูผู้เยี่ยมชมเลื่อนปุ่มยืนยันต่อหน้าคุณ แล้วเสิร์ฟ: ${stop.menu}`}
                en={`Watch the guest slide to confirm, then serve: ${stop.menu}`} />}
            </>
          )}

          {stage === 'done' && (
            <div>
              <div className="mx-auto w-24 h-24 rounded-full bg-gradient-accent text-accent-foreground flex items-center justify-center"><Check className="w-12 h-12" /></div>
              <p className="mt-5 text-2xl font-display font-bold">{t('pass.redeem.done')}</p>
              <p className="mt-1 text-base text-muted-foreground">{t('pass.redeem.doneBody', { menu: stop.menu })}</p>
            </div>
          )}
        </div>

        <div className="mt-6 space-y-3">
          {stage === 'ask' && !fatal && (
            <>
              <button onClick={() => setStage('code')} className="w-full h-14 rounded-2xl bg-gradient-accent text-accent-foreground font-bold">{t('pass.redeem.readyYes')}</button>
              <button onClick={onClose} className="w-full h-12 rounded-2xl border border-border surface-2 text-sm font-bold">{t('pass.redeem.readyNo')}</button>
            </>
          )}
          {showCode && !fatal && live && (
            <>
              <SlideToConfirm label={t('pass.redeem.slide')} disabled={stage === 'confirming'} onConfirm={confirm} />
              <p className="text-center text-sm text-muted-foreground">{t('pass.redeem.slideHint')}</p>
            </>
          )}
          {(fatal || stage === 'done') && (
            <button onClick={stage === 'done' || fatal === 'already_redeemed' ? onDone : onClose} className="w-full h-14 rounded-2xl bg-gradient-accent text-accent-foreground font-bold">{t('pass.redeem.continue')}</button>
          )}
        </div>
      </div>
      {passRef && stage !== 'done' && (
        <p className="max-w-md mx-auto px-6 pb-6 text-center text-xs text-muted-foreground">
          {t('pass.redeem.refFallback')} <span className="font-mono-data font-bold text-foreground select-all">{passRef}</span>
        </p>
      )}
      <RedeemSuccess win={win} onClose={() => setWin(null)} shareUrl={shareUrl} />
    </div>
  );
};

export default RedeemScreen;
