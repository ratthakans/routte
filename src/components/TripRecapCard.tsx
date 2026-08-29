import { forwardRef } from 'react';
import { useTranslation } from 'react-i18next';
import { MapPin, Sparkles } from 'lucide-react';
import type { GeneratedRoute } from '@/data/mockData';
import { stopImage } from '@/lib/stopVisual';

interface Props {
  route: GeneratedRoute;
  visitedCount: number;
  durationLabel?: string;
}

const TripRecapCard = forwardRef<HTMLDivElement, Props>(({ route, visitedCount, durationLabel }, ref) => {
  const { t } = useTranslation();
  // The story's hero moment leads the card — fall back to the first stop.
  const heroIndex = Math.max(0, route.stops.findIndex((s) => s.routeCategory === 'hero'));
  const hero = route.stops[heroIndex];
  const avatars = route.stops.slice(0, 5);

  // Decorative SVG polyline derived from stop count
  const polyPoints = avatars
    .map((_, i, arr) => {
      const x = 20 + (i / Math.max(1, arr.length - 1)) * 260;
      const y = 30 + Math.sin(i * 1.3) * 14 + (i % 2 === 0 ? 0 : 8);
      return `${x},${y}`;
    })
    .join(' ');

  return (
    <div
      ref={ref}
      className="relative w-[360px] aspect-[9/16] rounded-3xl overflow-hidden text-white"
      style={{ background: 'linear-gradient(160deg, #0b0b10 0%, #1a0f0a 60%, #2a0f08 100%)' }}
    >
      {/* Hero image */}
      <div className="absolute inset-0">
        <img src={stopImage(hero)} alt="" className="w-full h-full object-cover opacity-55"  loading="lazy" decoding="async" />
        <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0.2) 0%, rgba(0,0,0,0.5) 45%, rgba(10,5,3,0.97) 100%)' }} />
      </div>

      {/* Brand */}
      <div className="relative flex items-center justify-between px-6 pt-6">
        <span className="text-lg font-bold tracking-tight" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>ROUTTE</span>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider" style={{ background: 'rgba(249,115,22,0.2)', color: '#fdba74' }}>
          <Sparkles className="w-2.5 h-2.5" /> ORIONS VÆST
        </span>
      </div>

      {/* Title block */}
      <div className="relative px-6 mt-8">
        <p className="text-[10px] font-bold uppercase tracking-[0.2em]" style={{ color: '#f97316' }}>{route.daypart || 'Day'} ROUTTE</p>
        <h2 className="mt-1.5 text-3xl font-extrabold leading-[1.05] tracking-tight" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>
          {route.name}
        </h2>
        <div className="mt-2 flex items-center gap-1.5 text-xs text-white/70">
          <MapPin className="w-3 h-3" />
          {route.city}
        </div>
      </div>

      {/* Stop avatars + decorative polyline */}
      <div className="relative px-6 mt-6">
        <p className="text-[9px] uppercase tracking-[0.2em] text-white/60 mb-2 font-mono">{t('recap.path')}</p>
        <div className="relative h-20 rounded-2xl overflow-hidden" style={{ background: 'rgba(255,255,255,0.06)' }}>
          <svg width="300" height="80" className="absolute inset-0">
            <polyline
              points={polyPoints}
              fill="none"
              stroke="#f97316"
              strokeWidth="2"
              strokeLinecap="round"
              strokeDasharray="3 4"
              opacity="0.7"
            />
          </svg>
          <div className="absolute inset-0 flex items-center justify-around px-3">
            {avatars.map((s, i) => (
              <div key={s.id} className="relative w-10 h-10 rounded-full overflow-hidden border-2" style={{ borderColor: i === heroIndex ? '#f97316' : 'rgba(255,255,255,0.4)' }}>
                <img src={stopImage(s)} alt="" className="w-full h-full object-cover"  loading="lazy" decoding="async" />
              </div>
            ))}
            {route.stops.length > 5 && (
              <div className="w-10 h-10 rounded-full flex items-center justify-center text-[10px] font-bold border-2 border-white/30" style={{ background: 'rgba(0,0,0,0.5)' }}>
                +{route.stops.length - 5}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* The moment — the story's signature line, given real ceremony */}
      {route.momentOfDay && (
        <div className="relative px-6 mt-4">
          <div className="px-4 py-3 rounded-xl" style={{ background: 'linear-gradient(90deg, rgba(249,115,22,0.18), rgba(249,115,22,0.04))', border: '1px solid rgba(249,115,22,0.35)' }}>
            <p className="text-[9px] uppercase tracking-[0.2em] font-mono" style={{ color: '#fdba74' }}>{t('recap.moment')}</p>
            <p className="mt-1 text-[13px] leading-snug italic text-white/90" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
              “{route.momentOfDay}”
            </p>
          </div>
        </div>
      )}

      {/* Stats grid */}
      <div className="absolute bottom-16 left-6 right-6 grid grid-cols-3 gap-2">
        <Stat label={t('recap.stops')} value={`${visitedCount}`} />
        <Stat label={t('recap.distance')} value={route.totalDistance.replace(/\s/g, '')} />
        <Stat label={t('recap.time')} value={durationLabel || '—'} />
      </div>

      {/* Footer */}
      <div className="absolute bottom-5 left-6 right-6 flex items-center justify-between text-[10px] text-white/60">
        <span>routte.to</span>
        <span className="font-mono">#routtebuilt</span>
      </div>
    </div>
  );
});

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-xl px-2 py-2.5 text-center" style={{ background: 'rgba(255,255,255,0.08)', backdropFilter: 'blur(8px)' }}>
    <p className="text-base font-bold leading-none" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>{value}</p>
    <p className="text-[8px] uppercase tracking-wider text-white/60 mt-1">{label}</p>
  </div>
);

TripRecapCard.displayName = 'TripRecapCard';
export default TripRecapCard;
