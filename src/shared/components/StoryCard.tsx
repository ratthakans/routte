import { useTranslation } from 'react-i18next';
import { BookOpen, Clock, Utensils, Lightbulb, CircleSlash, BadgeCheck } from 'lucide-react';

/** The slice of a stop this card reads — structural, so any stop shape that has these fits. */
export interface StoryStop {
  story?: string;
  /** who told it: 'merchant' (the owner), 'curator' (Routte), 'community' */
  storySource?: string;
  hostName?: string;
  hostRole?: string;
  sinceYear?: number;
  bestMoment?: string;
  orderThis?: string;
  insiderTip?: string;
  avoidWhen?: string;
  /** people who answered "yes, it matched" */
  confirmedBy?: number;
}

/**
 * What Routte knows that a map doesn't: the place's story and the person
 * behind it, then the things a regular would tell you — when to come, what to
 * order, the tip, when to stay away — and how many people who went say it's
 * true. Without any of that it says so plainly instead of being padded.
 */
const StoryCard = ({ stop }: { stop: StoryStop }) => {
  const { t } = useTranslation();
  const insider = [
    stop.bestMoment && { icon: Clock, label: t('stop.bestMoment'), text: stop.bestMoment },
    stop.orderThis && { icon: Utensils, label: t('stop.orderThis'), text: stop.orderThis },
    stop.insiderTip && { icon: Lightbulb, label: t('stop.insiderTip'), text: stop.insiderTip },
    stop.avoidWhen && { icon: CircleSlash, label: t('stop.avoidWhen'), text: stop.avoidWhen },
  ].filter(Boolean) as Array<{ icon: typeof Clock; label: string; text: string }>;

  if (!stop.story && !stop.hostName && insider.length === 0) {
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
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-mono-data font-bold uppercase tracking-[0.2em] text-accent flex items-center gap-1.5">
          <BookOpen className="w-3.5 h-3.5" /> {t('stop.storyTitle')}
        </p>
        {!!stop.confirmedBy && (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-500">
            <BadgeCheck className="w-3.5 h-3.5" /> {t('stop.confirmedBy', { count: stop.confirmedBy })}
          </span>
        )}
      </div>
      {stop.story && <p className="mt-2 text-[14px] leading-relaxed text-foreground">{stop.story}</p>}
      {(stop.hostName || source) && (
        <p className="mt-2 text-[12px] text-muted-foreground">
          {stop.hostName && <>— <span className="text-foreground font-semibold">{stop.hostName}</span>{stop.hostRole ? `, ${stop.hostRole}` : ''}{stop.sinceYear ? ` · ${t('merchant.place.since', { year: stop.sinceYear })}` : ''}</>}
          {stop.hostName && source ? ' · ' : ''}
          {source}
        </p>
      )}
      {insider.length > 0 && (
        <ul className="mt-3 space-y-2 border-t border-accent/20 pt-3">
          {insider.map(({ icon: Icon, label, text }) => (
            <li key={label} className="flex gap-2.5">
              <Icon className="w-4 h-4 text-accent shrink-0 mt-0.5" />
              <p className="text-[13px] leading-snug">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">{label}</span>
                {text}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export default StoryCard;
