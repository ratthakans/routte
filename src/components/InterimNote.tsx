import { useTranslation } from 'react-i18next';
import { Hourglass } from 'lucide-react';

/**
 * The quiet label under interim text: written from facts only, shown until a
 * local's story replaces it. Never shown next to local knowledge.
 */
const InterimNote = ({ className = '' }: { className?: string }) => {
  const { t } = useTranslation();
  return (
    <p className={`text-[11px] text-muted-foreground/80 flex items-center gap-1.5 ${className}`}>
      <Hourglass className="w-3 h-3 shrink-0" aria-hidden="true" /> {t('stop.interimNote')}
    </p>
  );
};

export default InterimNote;
