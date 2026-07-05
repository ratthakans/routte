// A passport-style ink stamp for a visited city. Rotated, double-bordered,
// inked in a rotating palette — the "gimmick" of the Routte passport.
const INKS = ['#d0654a', '#4a7fd0', '#3f9d78', '#9a6fd0', '#c79a3f', '#d05a8a'];
const ROTS = [-6, 5, -3, 7, -5, 4, -7, 3];

const fmt = (iso?: string) => {
  if (!iso) return '';
  try { return new Date(iso).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }).toUpperCase(); }
  catch { return ''; }
};

interface Props { city: string; date?: string; trips?: number; index: number }

const CityStamp = ({ city, date, trips, index }: Props) => {
  const ink = INKS[index % INKS.length];
  const rot = ROTS[index % ROTS.length];
  return (
    <div className="flex items-center justify-center py-1" style={{ transform: `rotate(${rot}deg)` }}>
      <div
        className="relative w-full aspect-square max-w-[104px] rounded-full flex flex-col items-center justify-center text-center select-none"
        style={{ border: `2px solid ${ink}`, color: ink, opacity: 0.92, boxShadow: `inset 0 0 0 3px ${ink}22` }}
      >
        {/* inner dashed ring */}
        <div className="absolute inset-[7px] rounded-full" style={{ border: `1px dashed ${ink}`, opacity: 0.55 }} />
        <span className="text-[7px] font-bold tracking-[0.18em] leading-none" style={{ opacity: 0.85 }}>✦ ROUTTE ✦</span>
        <span className="mt-1 px-1 text-[12px] font-display font-extrabold uppercase leading-[1.05] tracking-tight break-words max-w-[76px]">{city}</span>
        <span className="mt-1 text-[7px] font-mono-data tracking-wider" style={{ opacity: 0.8 }}>{fmt(date)}</span>
        {trips ? <span className="mt-0.5 text-[6.5px] font-mono-data" style={{ opacity: 0.7 }}>{trips} {trips === 1 ? 'TRIP' : 'TRIPS'}</span> : null}
      </div>
    </div>
  );
};

export default CityStamp;
