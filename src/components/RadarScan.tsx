import { useTranslation } from 'react-i18next';

type Pt = { lat: number; lng: number };

interface Props {
  here: Pt | null;
  /** Stops found, in walking order. Empty while scanning. */
  stops: Array<{ lat?: number; lng?: number; name: string }>;
  scanning: boolean;
  /** Search radius in metres — the outer ring. */
  radius?: number;
  onPick?: (index: number) => void;
}

// Metres east/north of `here` — flat-earth is plenty inside a kilometre.
const offset = (here: Pt, p: Pt) => ({
  x: (p.lng - here.lng) * 111320 * Math.cos((here.lat * Math.PI) / 180),
  y: (p.lat - here.lat) * 110540,
});

/**
 * Walk Mode's radar. While Routte looks, a sweep turns around you; when the
 * hour is found, each stop lands where it really is — bearing and distance
 * from where you stand — joined in walking order. Nothing here is decoration:
 * the rings are real distances and the blips are the real places.
 */
const RadarScan = ({ here, stops, scanning, radius = 800, onPick }: Props) => {
  const { t } = useTranslation();
  const S = 280;              // svg size
  const C = S / 2;            // centre
  const R = C - 14;           // outer ring radius in px
  const pts = here
    ? stops.map((s) => (typeof s.lat === 'number' && typeof s.lng === 'number' ? offset(here, { lat: s.lat, lng: s.lng }) : null))
    : [];
  // While scanning the rings show the search radius. Once found, zoom to the
  // farthest stop (never tighter than 150 m) so stops a block apart don't sit
  // on top of each other at an 800 m scale.
  const farthest = Math.max(0, ...pts.map((p) => (p ? Math.hypot(p.x, p.y) : 0)));
  const far = scanning || farthest === 0 ? radius : Math.max(150, farthest * 1.25);
  const toPx = (p: { x: number; y: number }) => ({ cx: C + (p.x / far) * R, cy: C - (p.y / far) * R });
  const placed = pts.map((p) => (p ? toPx(p) : null));
  const path = placed.filter(Boolean).map((p, i) => `${i === 0 ? 'M' : 'L'}${p!.cx.toFixed(1)},${p!.cy.toFixed(1)}`).join(' ');
  const ringLabel = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 10) * 10} m`);

  return (
    <div className="relative mx-auto" style={{ width: S, height: S }} role="img"
      aria-label={scanning ? t('walk.radarScanning') : t('walk.radarFound', { count: stops.length })}>
      <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`} className="absolute inset-0">
        <defs>
          <radialGradient id="radar-bg" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="hsl(var(--accent))" stopOpacity="0.10" />
            <stop offset="100%" stopColor="hsl(var(--accent))" stopOpacity="0.02" />
          </radialGradient>
        </defs>
        <circle cx={C} cy={C} r={R} fill="url(#radar-bg)" stroke="hsl(var(--accent) / 0.35)" />
        {[0.33, 0.66].map((f) => (
          <circle key={f} cx={C} cy={C} r={R * f} fill="none" stroke="hsl(var(--accent) / 0.18)" strokeDasharray="3 5" />
        ))}
        <line x1={C} y1={C - R} x2={C} y2={C + R} stroke="hsl(var(--accent) / 0.10)" />
        <line x1={C - R} y1={C} x2={C + R} y2={C} stroke="hsl(var(--accent) / 0.10)" />
        <text x={C + 4} y={C - R * 0.66 + 11} fontSize="9" fill="hsl(var(--muted-foreground))" className="font-mono-data">{ringLabel(far * 0.66)}</text>
        <text x={C + 4} y={C - R + 11} fontSize="9" fill="hsl(var(--muted-foreground))" className="font-mono-data">{ringLabel(far)}</text>

        {/* Walking order, drawn once the hour is found */}
        {!scanning && path && (
          <path d={`M${C},${C} ${path.replace(/^M/, 'L')}`} fill="none" stroke="hsl(var(--accent))" strokeWidth="2"
            strokeDasharray="5 5" strokeLinecap="round" className="radar-path" />
        )}

        {/* You */}
        <circle cx={C} cy={C} r="7" fill="hsl(var(--accent))" />
        <circle cx={C} cy={C} r="7" fill="none" stroke="hsl(var(--accent))" className="radar-ping" />
      </svg>

      {/* The sweep — a rotating cone, CSS so it keeps turning while React waits on the network */}
      {scanning && (
        <div className="absolute rounded-full radar-sweep pointer-events-none" style={{ inset: 14 }} aria-hidden />
      )}

      {/* Blips */}
      {!scanning && placed.map((p, i) => p && (
        <button
          key={i}
          onClick={() => onPick?.(i)}
          aria-label={`${i + 1}. ${stops[i].name}`}
          className="absolute w-7 h-7 -ml-3.5 -mt-3.5 rounded-full bg-gradient-accent text-accent-foreground text-[11px] font-bold flex items-center justify-center shadow-lg shadow-accent/40 radar-blip"
          style={{ left: p.cx, top: p.cy, animationDelay: `${i * 140}ms` }}
        >
          {i + 1}
        </button>
      ))}
    </div>
  );
};

export default RadarScan;
