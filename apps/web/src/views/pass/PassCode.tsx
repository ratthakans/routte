'use client';
// The code face shown inside CountdownCode's ring. Things only a live phone does — a clock ticking to
// the hundredth and drifting stripes — so a screenshot of an old code is obvious to staff.
import { useEffect, useState } from 'react';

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
    <span className="font-mono-data tabular-nums text-[11px] text-neutral-600">
      {pad(now.getHours())}:{pad(now.getMinutes())}:{pad(now.getSeconds())}<span className="text-orange-600">.{pad(Math.floor(now.getMilliseconds() / 10))}</span>
    </span>
  );
};

/** `onLive(true)` while mounted: CountdownCode only renders this when a code is actually live. */
const PassCode = ({ code, onLive }: { code: string; onLive: (live: boolean) => void }) => {
  useEffect(() => { onLive(true); return () => onLive(false); }, [onLive]);
  return (
    <div className="relative w-full h-full flex flex-col items-center justify-center overflow-hidden">
      <style>{`
        @keyframes pass-drift { from { background-position: 0 0; } to { background-position: 88.27px 0; } }
        @media (prefers-reduced-motion: reduce) { .pass-anim { animation: none !important; } }
      `}</style>
      <div className="pass-anim absolute inset-0 opacity-[0.16]" aria-hidden
        style={{ backgroundImage: 'repeating-linear-gradient(115deg, #f97316 0 18px, transparent 18px 80px)', backgroundSize: '88.27px 100%', animation: 'pass-drift 3.2s linear infinite' }} />
      <div className="relative text-center">
        <p className="font-mono-data font-bold text-[38px] leading-none tracking-[0.1em] tabular-nums text-neutral-900">{code}</p>
        <div className="mt-3"><LiveClock /></div>
      </div>
    </div>
  );
};

export default PassCode;
