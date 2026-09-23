import { useTranslation } from 'react-i18next';
import { BookOpen } from 'lucide-react';
import type { RouteStop } from '@/data/mockData';

/**
 * The place's own story — the local knowledge Routte routes on — with the
 * person behind it and who told it. Shown only when there is one: a place
 * without a reviewed story says so plainly instead of being padded.
 */
const StoryCard = ({ stop }: { stop: Pick<RouteStop, 'story' | 'storySource' | 'hostName' | 'hostRole' | 'sinceYear'> }) => {
  const { t } = useTranslation();
  if (!stop.story && !stop.hostName) {
    return (
      <p className="text-[12px] text-muted-foreground flex items-center gap-1.5">
        <BookOpen className="w-3.5 h-3.5 shrink-0" /> {t('stop.noStoryYet')}
      </p>
    );
  }
  const source = stop.storySource === 'merchant' ? t('stop.toldByOwner')
    : stop.storySource === 'curator' ? t('stop.toldByRoutte')
    : stop.storySource === 'community' ? t('stop.toldByCommunity') : null;
  return (
    <section className="rounded-2xl border border-accent/30 bg-accent/5 p-4">
      <p className="text-[10px] font-mono-data font-bold uppercase tracking-[0.2em] text-accent flex items-center gap-1.5">
        <BookOpen className="w-3.5 h-3.5" /> {t('stop.storyTitle')}
      </p>
      {stop.story && <p className="mt-2 text-[14px] leading-relaxed text-foreground">{stop.story}</p>}
      {(stop.hostName || source) && (
        <p className="mt-2 text-[12px] text-muted-foreground">
          {stop.hostName && <>— <span className="text-foreground font-semibold">{stop.hostName}</span>{stop.hostRole ? `, ${stop.hostRole}` : ''}{stop.sinceYear ? ` · ${t('merchant.place.since', { year: stop.sinceYear })}` : ''}</>}
          {stop.hostName && source ? ' · ' : ''}
          {source}
        </p>
      )}
    </section>
  );
};

export default StoryCard;
