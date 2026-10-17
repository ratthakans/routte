import { useTranslation } from 'react-i18next';
import { Clock, MapPin, Tag, Wallet } from 'lucide-react';
import type { PlaceFacts } from '@/lib/experience';
import { categoryLabel } from '@/lib/labels';

/**
 * What Routte shows about a place no local has told it about yet: plain facts
 * (area, today's hours, kind of place, price) and the honest label. Never any
 * prose — "if there's no local story Routte stays silent".
 */
const FactsCard = ({
  facts, extra = [], compact = false, className = '',
}: {
  facts: PlaceFacts;
  /** further fact chips (e.g. an interim writeup's highlights in Explore) */
  extra?: string[];
  /** a single line for lists (shared page) */
  compact?: boolean;
  className?: string;
}) => {
  const { t } = useTranslation();
  const chips: Array<{ key: string; icon: typeof Clock; text: string; label: string }> = [];
  if (facts.area) chips.push({ key: 'area', icon: MapPin, text: facts.area, label: t('stop.factArea') });
  if (facts.hoursToday) chips.push({ key: 'hours', icon: Clock, text: facts.hoursToday, label: t('stop.factHoursToday') });
  if (facts.category) chips.push({ key: 'cat', icon: Tag, text: categoryLabel(facts.category), label: t('stop.factCategory') });
  if (facts.priceLevel) chips.push({ key: 'price', icon: Wallet, text: facts.priceLevel, label: t('stop.factPrice') });

  const label = <p className="text-[11px] text-muted-foreground/80">{t('stop.noLocalStory')}</p>;
  const chipCls = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-secondary text-foreground/80 text-[11px] font-medium';

  if (compact) {
    return (
      <div className={`flex flex-wrap items-center gap-1 ${className}`}>
        {chips.map((c) => (
          <span key={c.key} className={chipCls} aria-label={`${c.label}: ${c.text}`}>
            <c.icon className="w-3 h-3 shrink-0 text-muted-foreground" aria-hidden="true" />{c.text}
          </span>
        ))}
        <span className="text-[10px] text-muted-foreground/80">{t('stop.noLocalStory')}</span>
      </div>
    );
  }

  return (
    <div className={`rounded-xl border border-border/60 bg-secondary/40 p-3 space-y-2 ${className}`}>
      {(chips.length > 0 || extra.length > 0) && (
        <div className="flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <span key={c.key} className={chipCls} aria-label={`${c.label}: ${c.text}`}>
              <c.icon className="w-3 h-3 shrink-0 text-muted-foreground" aria-hidden="true" />{c.text}
            </span>
          ))}
          {extra.map((h) => <span key={`x-${h}`} className={chipCls}>{h}</span>)}
        </div>
      )}
      {label}
    </div>
  );
};

export default FactsCard;
