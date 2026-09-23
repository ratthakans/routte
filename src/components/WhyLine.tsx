import { useTranslation } from 'react-i18next';

/**
 * "Why Routte picked this" — the one line that makes a stop a recommendation
 * rather than a search result. Written by the engine from the place's reviewed
 * story and the moment (time, feeling, company), never from anything a venue
 * paid for. Holds its space with a shimmer while the writing is still landing.
 */
const WhyLine = ({ why, writing, className = '' }: { why?: string; writing?: boolean; className?: string }) => {
  const { t } = useTranslation();
  if (!why && !writing) return null;
  return (
    <div className={`border-l-2 border-accent/60 pl-2.5 ${className}`}>
      <p className="text-[9px] font-mono-data font-bold uppercase tracking-[0.18em] text-accent">{t('route.whyPicked')}</p>
      {why
        ? <p className="text-[12px] leading-snug text-foreground/90 mt-0.5">{why}</p>
        : <div className="skeleton h-2.5 w-48 rounded-full mt-1.5" />}
    </div>
  );
};

export default WhyLine;
