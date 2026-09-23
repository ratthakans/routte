import { useTranslation } from 'react-i18next';
import type { LiveKind } from '@/data/mockData';

// What a venue told Routte in the last few hours. Colours say how to read it:
// accent = a reason to go (special, live music, quiet), amber = plan around it
// (busy, closing early), red = don't (sold out).
const TONE: Record<LiveKind, string> = {
  special: 'bg-accent/15 text-accent border-accent/40',
  live_music: 'bg-accent/15 text-accent border-accent/40',
  quiet: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/40',
  busy: 'bg-amber-400/15 text-amber-500 border-amber-400/40',
  closing_early: 'bg-amber-400/15 text-amber-500 border-amber-400/40',
  sold_out: 'bg-destructive/15 text-destructive border-destructive/40',
};

export const LIVE_KINDS: LiveKind[] = ['special', 'live_music', 'quiet', 'busy', 'closing_early', 'sold_out'];

export const isLiveKind = (k: unknown): k is LiveKind => typeof k === 'string' && (LIVE_KINDS as string[]).includes(k);

const LiveChips = ({ live, withNote = false, className = '' }: {
  live?: Array<{ kind: string; note?: string | null }> | null;
  withNote?: boolean;
  className?: string;
}) => {
  const { t } = useTranslation();
  const items = (live || []).filter((l) => isLiveKind(l.kind)) as Array<{ kind: LiveKind; note?: string | null }>;
  if (items.length === 0) return null;
  return (
    <span className={`inline-flex flex-wrap items-center gap-1 ${className}`}>
      {items.map((l, i) => (
        <span
          key={`${l.kind}-${i}`}
          className={`inline-flex items-center gap-1 text-[9px] px-1.5 py-0.5 rounded-full font-bold uppercase tracking-wider border ${TONE[l.kind]}`}
        >
          <span className="w-1 h-1 rounded-full bg-current animate-pulse" aria-hidden />
          {t(`live.${l.kind}`)}
          {withNote && l.note ? <span className="normal-case tracking-normal font-medium opacity-80">· {l.note}</span> : null}
        </span>
      ))}
    </span>
  );
};

export default LiveChips;
