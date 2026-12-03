'use client';
// The screen staff look at once a stop is redeemed. It has to be hard to fake with a screenshot
// or an old screen: a clock that keeps running (Bangkok time, corrected to the server's clock),
// the time since this redemption counting up, and stripes that never stop moving.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import StaffCard from '@/shared/redeem/StaffCard';
import type { PassStop } from '@/lib/pass';

const bangkok = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
const bangkokDay = new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', year: 'numeric' });

export const clockText = (ms: number) => bangkok.format(ms);
/** 7 → "0:07", 3725 → "1:02:05". */
export const sinceText = (seconds: number) => {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), p = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(s % 60)}` : `${m}:${p(s % 60)}`;
};

/** Now, in server time, refreshed every frame. */
const useNow = (offset: number) => {
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    let raf = 0;
    const tick = () => { setNow(Date.now() + offset); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [offset]);
  return now;
};

const RedeemProof = ({ stop, total, redeemedAt, offset }: { stop: PassStop; total: number; redeemedAt: number; offset: number }) => {
  const { t } = useTranslation();
  const now = useNow(offset);
  const ms = ((now % 1000) + 1000) % 1000;
  return (
    <div className="w-full text-center" data-testid="redeem-proof">
      <style>{`
        @keyframes proof-drift { from { background-position: 0 0; } to { background-position: 88.27px 0; } }
        @media (prefers-reduced-motion: reduce) { .proof-anim { animation: none !important; } }
      `}</style>
      <div className="relative overflow-hidden rounded-3xl border-2 border-accent bg-white text-neutral-900">
        <div className="proof-anim absolute inset-0 opacity-[0.2]" aria-hidden
          style={{ backgroundImage: 'repeating-linear-gradient(115deg, #f97316 0 18px, transparent 18px 80px)', backgroundSize: '88.27px 100%', animation: 'proof-drift 2.4s linear infinite' }} />
        <div className="relative px-5 py-6">
          <p role="status" className="inline-flex items-center gap-2 text-2xl font-display font-bold">
            <span className="w-8 h-8 rounded-full bg-neutral-900 text-white inline-flex items-center justify-center"><Check className="w-5 h-5" /></span>
            {t('pass.redeem.done')}
          </p>
          <p className="mt-4 text-sm font-mono-data font-bold uppercase tracking-[0.18em]">{t('pass.redeem.stopOf', { n: stop.position, total })}</p>
          <p className="mt-1 text-3xl font-display font-bold leading-tight text-balance">{stop.venue}</p>
          <p className="mt-3 text-xl font-semibold leading-snug text-balance">{stop.menu}</p>
          <p className="mt-5 font-mono-data font-bold tabular-nums leading-none" aria-hidden>
            <span className="text-[52px]">{clockText(now)}</span><span className="text-2xl text-orange-600">.{Math.floor(ms / 100)}</span>
          </p>
          <p className="mt-1 text-xs font-mono-data text-neutral-700">{bangkokDay.format(now)}</p>
          <div className="mt-3 h-2 rounded-full bg-neutral-900/10 overflow-hidden" aria-hidden>
            <div className="h-full rounded-full bg-orange-600" style={{ width: `${ms / 10}%` }} />
          </div>
          <p className="mt-4 text-base font-semibold tabular-nums">{t('pass.redeem.redeemedAt', { time: clockText(redeemedAt) })}</p>
          <p className="text-base tabular-nums">{t('pass.redeem.since', { time: sinceText((now - redeemedAt) / 1000) })}</p>
        </div>
      </div>
      <StaffCard className="mt-4"
        th={`เช็กว่านาฬิกากำลังเดินและตรงกับเวลาตอนนี้ แล้วเสิร์ฟ: ${stop.menuTh || stop.menu}`}
        en={`Check the clock is moving and shows the time now, then serve: ${stop.menu}`} />
    </div>
  );
};

export default RedeemProof;
