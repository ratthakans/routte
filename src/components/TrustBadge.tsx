import { ShieldCheck, Sparkles, Globe2 } from 'lucide-react';
import type { TrustLevel } from '@/lib/trustLevel';

interface Props {
  level: TrustLevel;
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * Source badge.
 *  - verified  → ROUTTE-branded amber pill (top-tier partner)
 *  - registered → ROUTTE-branded coral gradient pill (curated)
 *  - discovered → minimal neutral "Google" chip
 */
const TrustBadge = ({ level, size = 'sm', className = '' }: Props) => {
  const px = size === 'sm' ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-0.5 text-[10px]';
  const iconSize = size === 'sm' ? 'w-2.5 h-2.5' : 'w-3 h-3';

  if (level === 'verified') {
    return (
      <span className={`inline-flex items-center gap-1 rounded-full bg-amber-400 text-amber-950 font-bold uppercase tracking-[0.16em] shadow-sm shadow-amber-500/30 ${px} ${className}`}>
        <ShieldCheck className={iconSize} />
        <span className="font-logo tracking-normal text-[10px] leading-none">ROUTTE</span>
      </span>
    );
  }
  if (level === 'registered') {
    return (
      <span className={`inline-flex items-center gap-1 rounded-full bg-gradient-accent text-accent-foreground font-bold uppercase tracking-[0.16em] shadow-sm shadow-accent/30 ${px} ${className}`}>
        <Sparkles className={iconSize} />
        <span className="font-logo tracking-normal text-[10px] leading-none">ROUTTE</span>
      </span>
    );
  }
  return (
    <span className={`inline-flex items-center gap-0.5 rounded-full bg-background/70 backdrop-blur border border-border/60 text-muted-foreground font-medium uppercase tracking-wider ${px} ${className}`}>
      <Globe2 className={iconSize} />
      Google
    </span>
  );
};

export default TrustBadge;
