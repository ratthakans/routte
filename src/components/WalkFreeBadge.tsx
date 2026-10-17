import { useTranslation } from 'react-i18next';
import { Crown } from 'lucide-react';
import { isWalkFree } from '@/lib/walkAccess';

/**
 * The small chip beside Walk Mode: "Free until 31 Jan" while it is free for
 * everyone, then "Pro". See src/lib/walkAccess.ts.
 */
const WalkFreeBadge = ({ className = '' }: { className?: string }) => {
  const { t } = useTranslation();
  const free = isWalkFree();
  return (
    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider align-middle ${free ? 'bg-accent/15 text-accent' : 'bg-gradient-accent text-accent-foreground'} ${className}`}>
      {!free && <Crown className="w-2.5 h-2.5" aria-hidden="true" />}
      {free ? t('walk.freeUntilBadge') : t('walk.proBadge')}
    </span>
  );
};

export default WalkFreeBadge;
