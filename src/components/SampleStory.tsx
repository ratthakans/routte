import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, FlaskConical } from 'lucide-react';
import { useSampleStory } from '@/lib/sampleStories';
import { writeupLang } from '@/lib/interimWriteups';

/**
 * A SAMPLE of what a local might tell about this kind of place — never this
 * place's own words. Rendered only under a FactsCard (a place with no local
 * story); always behind the loud label and the one-line explainer, dashed and
 * muted so it can't be mistaken for a real story. Nothing renders when the
 * place has a real story or no sample.
 */
const SampleStory = ({ poiId, className = '' }: { poiId: string | null | undefined; className?: string }) => {
  const { t, i18n } = useTranslation();
  const sample = useSampleStory(poiId, writeupLang(i18n.language));
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  if (!sample) return null;

  const rows: Array<[string, string | undefined]> = [
    [t('stop.sampleBestMoment'), sample.bestMoment],
    [t('stop.sampleOrderThis'), sample.orderThis],
    [t('stop.sampleInsiderTip'), sample.insiderTip],
  ];

  return (
    <section
      className={`rounded-xl border border-dashed border-amber-400/50 bg-muted/30 ${className}`}
      aria-label={t('stop.sampleStoryLabel')}
      data-sample-story=""
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={bodyId}
        className="w-full flex items-start gap-2 px-3 py-2.5 text-left"
      >
        <FlaskConical className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-500" aria-hidden="true" />
        <span className="flex-1 min-w-0">
          <span className="block text-[11px] font-bold uppercase tracking-wide text-amber-600 dark:text-amber-300">{t('stop.sampleStoryLabel')}</span>
          <span className="block text-[11px] text-muted-foreground">{t('stop.sampleStoryExplainer')}</span>
        </span>
        <ChevronDown className={`w-4 h-4 mt-0.5 shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div id={bodyId} className="px-3 pb-3 space-y-2 text-muted-foreground">
          <p className="text-sm italic leading-relaxed">{sample.story}</p>
          {sample.hostRole && <p className="text-[11px]">{t('stop.sampleVoice', { role: sample.hostRole })}</p>}
          {rows.filter(([, v]) => !!v).map(([label, v]) => (
            <p key={label} className="text-[12px] leading-snug">
              <span className="font-semibold text-foreground/70">{label}: </span>{v}
            </p>
          ))}
          <p className="text-[10px] font-semibold text-amber-600 dark:text-amber-300">{t('stop.sampleStoryLabel')}</p>
        </div>
      )}
    </section>
  );
};

export default SampleStory;
