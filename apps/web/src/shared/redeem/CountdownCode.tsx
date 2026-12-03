'use client';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { QRCodeSVG } from 'qrcode.react';
import { Loader2, RefreshCw } from 'lucide-react';

/** What a `mint()` answers: a one-time code and when it lapses (epoch ms), or an error code. */
export type MintResult = { token: string; expiresAt: number } | { error: string };

export interface CountdownCodeProps {
  /** Mints while true, resets when it turns false (a closed sheet, a hidden tab). */
  active: boolean;
  /** Asks the server for a fresh one-time code. Knows nothing about who is asking. */
  mint: () => Promise<MintResult>;
  /** The server's code lifetime in seconds. Default 60. */
  windowSec?: number;
  /** The text inside the default QR. Default `routte:redeem:<token>`. */
  encode?: (token: string) => string;
  /** Replaces the QR (e.g. an animated screen the staff can watch). Gets the live token. */
  renderCode?: (token: string) => ReactNode;
  /** Called after each successful mint (haptics, analytics). */
  onMinted?: () => void;
  /** Fully replaces the retry-button text. Default `shared.redeem.retry`. */
  retryLabel?: string;
}

const SIZE = 304;
const R = 136;
const C = 2 * Math.PI * R;

type ErrorCode = 'rate_limited' | 'unauthenticated' | 'offline' | 'failed';

/**
 * A one-time code with a countdown ring that refreshes itself as the window
 * lapses, so a screenshot is worthless the moment it is used or expires.
 *
 * Hard-won behaviour, kept from the passport QR:
 *  - one mint at a time — the ring ticks 4×/s and must not request on every
 *    tick once the window lapses;
 *  - after a failure the auto-refresh stops and retry is held back (2s, 4s, 8s…
 *    capped at 30s; a rate limit waits at least 10s);
 *  - the window is measured on this device's clock, so a phone running ahead
 *    does not see every fresh code as already expired;
 *  - offline gets its own message: ask the venue for wifi, don't retry.
 */
export default function CountdownCode({
  active, mint, windowSec = 60, encode, renderCode, onMinted, retryLabel,
}: CountdownCodeProps) {
  const { t } = useTranslation();
  const [token, setToken] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState(0);
  const [remaining, setRemaining] = useState(windowSec);
  const [errorCode, setErrorCode] = useState<ErrorCode | null>(null);
  const [loading, setLoading] = useState(false);
  const [coolingDown, setCoolingDown] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const cooldownTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const inFlight = useRef(false);
  const failures = useRef(0);
  // The latest callbacks, without making `doMint` change identity — a changed
  // identity would re-run the countdown effect and could mint twice.
  const mintRef = useRef(mint);
  const onMintedRef = useRef(onMinted);
  mintRef.current = mint;
  onMintedRef.current = onMinted;

  const doMint = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    setErrorCode(null);
    try {
      const res = await mintRef.current();
      if ('error' in res) {
        // No live window: the countdown effect unwinds, and the next attempt is
        // the person's own tap on retry.
        setExpiresAt(0);
        setToken(null);
        failures.current += 1;
        const backoff = Math.min(30_000, 2000 * 2 ** (failures.current - 1));
        const wait = res.error === 'rate_limited' ? Math.max(10_000, backoff) : backoff;
        setCoolingDown(true);
        clearTimeout(cooldownTimer.current);
        cooldownTimer.current = setTimeout(() => setCoolingDown(false), wait);
        setErrorCode(
          res.error === 'rate_limited' ? 'rate_limited'
            : res.error === 'unauthenticated' ? 'unauthenticated'
            : typeof navigator !== 'undefined' && !navigator.onLine ? 'offline'
            : 'failed',
        );
        return;
      }
      failures.current = 0;
      setToken(res.token);
      const ttl = res.expiresAt - Date.now();
      setExpiresAt(Date.now() + (ttl > 5000 && ttl <= windowSec * 1000 ? ttl : windowSec * 1000));
      onMintedRef.current?.();
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, [windowSec]);

  // Mint when it becomes active, clear when it stops.
  useEffect(() => {
    if (active) void doMint();
    else {
      setToken(null);
      setErrorCode(null);
      setExpiresAt(0);
      failures.current = 0;
      clearTimeout(cooldownTimer.current);
      setCoolingDown(false);
    }
  }, [active, doMint]);

  useEffect(() => () => clearTimeout(cooldownTimer.current), []);

  // Countdown + auto-refresh when the window lapses.
  useEffect(() => {
    if (!active || !expiresAt) return;
    const tick = () => {
      const secs = Math.max(0, Math.round((expiresAt - Date.now()) / 1000));
      setRemaining(secs);
      if (secs <= 0) void doMint();
    };
    tick();
    timer.current = setInterval(tick, 250);
    return () => clearInterval(timer.current);
  }, [active, expiresAt, doMint]);

  const progress = Math.max(0, Math.min(1, remaining / windowSec));
  const showCode = !!token && !errorCode;

  return (
    <>
      <div className="relative w-[304px] h-[304px] max-w-full flex items-center justify-center">
        <svg className="absolute inset-0 -rotate-90" width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden>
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
          {showCode ? (
            renderCode
              ? renderCode(token!)
              : <QRCodeSVG value={encode ? encode(token!) : `routte:redeem:${token}`} size={204} level="M" includeMargin={false} />
          ) : errorCode ? (
            <div className="text-center px-5">
              <p className="text-xs text-neutral-600 mb-3" role="alert">
                {t({
                  rate_limited: 'shared.redeem.rateLimited',
                  unauthenticated: 'shared.redeem.signInAgain',
                  offline: 'shared.redeem.offline',
                  failed: 'shared.redeem.failed',
                }[errorCode])}
              </p>
              <button
                onClick={() => void doMint()}
                disabled={loading || coolingDown}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-accent text-accent-foreground text-[11px] font-bold disabled:opacity-50"
              >
                {loading ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />} {retryLabel ?? t('shared.redeem.retry')}
              </button>
            </div>
          ) : (
            <Loader2 className="w-6 h-6 animate-spin text-neutral-400" />
          )}
        </div>
      </div>

      {showCode && (
        <p className="mt-6 text-[11px] font-mono-data text-muted-foreground text-center">
          {t('shared.redeem.refreshesIn')}{' '}
          <span className="text-accent font-bold tabular-nums">{t('shared.redeem.secondsShort', { n: remaining })}</span>
        </p>
      )}
    </>
  );
}
