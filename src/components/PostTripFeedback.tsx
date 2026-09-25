import { useState } from 'react';
import { motion } from 'framer-motion';
import { X, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';
import { track } from '@/lib/analytics';

interface Props {
  routeId: string;
  city?: string;
  persona?: string;
  onClose: () => void;
}

// Ids only — the labels these carry are stored on the row, so they must not
// change with the reader's language. The wording lives in the locale files.
const SENTIMENT_TAGS = [
  'hidden_gem', 'authentic', 'scenic', 'tasty', 'crowded', 'overrated', 'pricey', 'cozy',
] as const;

const PACE_OPTIONS = ['too_slow', 'just_right', 'too_rushed'] as const;
// Three words instead of five stars: Routte tells people it doesn't choose by
// stars, so it shouldn't ask them to hand any out. Stored on the same 1–5
// scale (overall_rating) so the history stays comparable.
const VERDICTS = [
  { id: 'meh', rating: 2 },
  { id: 'good', rating: 4 },
  { id: 'great', rating: 5 },
] as const;

export default function PostTripFeedback({ routeId, city, persona, onClose }: Props) {
  const { t } = useTranslation();
  const [rating, setRating] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [pace, setPace] = useState<string>('just_right');
  const [freeText, setFreeText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const toggleTag = (id: string) =>
    setTags((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const sentiment =
    rating >= 4 ? 'positive' : rating === 3 ? 'neutral' : rating > 0 ? 'negative' : null;

  const submit = async () => {
    if (!rating) {
      toast.error(t('feedback.rateFirst'));
      return;
    }
    setSubmitting(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error('not signed in');
      const { error } = await supabase.from('trip_feedback').insert({
        user_id: u.user.id,
        route_id: routeId,
        city: city ?? null,
        persona: persona ?? null,
        overall_rating: rating,
        sentiment,
        pace_feedback: pace,
        free_text: freeText || null,
      });
      if (error) throw error;
      track('feedback_submitted', { route_id: routeId, rating, tags, pace });
      toast.success(t('feedback.thanks'));
      onClose();
    } catch (e) {
      console.error(e);
      toast.error(t('feedback.saveFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-50 bg-foreground/60 backdrop-blur-sm flex items-end md:items-center justify-center"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-background rounded-t-3xl md:rounded-3xl border border-border p-5 space-y-4 max-h-[90dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-accent" />
            <h2 className="text-base font-display font-bold">{t('feedback.title')}</h2>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full surface-2 flex items-center justify-center" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs text-muted-foreground -mt-1">{t('feedback.subtitle')}</p>

        {/* Star rating */}
        <div className="grid grid-cols-3 gap-2 py-1">
          {VERDICTS.map((v) => (
            <button
              key={v.id}
              onClick={() => setRating(v.rating)}
              aria-pressed={rating === v.rating}
              className={`h-12 rounded-xl text-sm font-bold border transition-all ${
                rating === v.rating ? 'bg-gradient-accent text-accent-foreground border-transparent' : 'border-border text-foreground hover:bg-secondary'
              }`}
            >
              {t(`feedback.verdict.${v.id}`)}
            </button>
          ))}
        </div>

        {/* Sentiment tags */}
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">{t('feedback.vibes')}</p>
          <div className="flex flex-wrap gap-1.5">
            {SENTIMENT_TAGS.map((id) => (
              <button
                key={id}
                onClick={() => toggleTag(id)}
                className={`px-2.5 py-1.5 rounded-full text-xs font-medium border transition-all ${
                  tags.includes(id)
                    ? 'bg-gradient-accent text-accent-foreground border-transparent'
                    : 'border-border text-foreground hover:bg-secondary'
                }`}
              >
                {t(`feedback.tags.${id}`)}
              </button>
            ))}
          </div>
        </div>

        {/* Pace */}
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">{t('feedback.pace')}</p>
          <div className="flex gap-1.5">
            {PACE_OPTIONS.map((id) => (
              <button
                key={id}
                onClick={() => setPace(id)}
                className={`flex-1 h-10 rounded-xl text-xs font-medium border transition-all ${
                  pace === id
                    ? 'bg-gradient-accent text-accent-foreground border-transparent'
                    : 'border-border text-foreground'
                }`}
              >
                {t(`feedback.paces.${id}`)}
              </button>
            ))}
          </div>
        </div>

        {/* Optional text */}
        <textarea
          value={freeText}
          onChange={(e) => setFreeText(e.target.value)}
          placeholder={t('feedback.surprisedPh')}
          rows={2}
          maxLength={280}
          className="w-full p-3 rounded-xl border border-border bg-background text-sm resize-none focus:outline-none focus:border-accent"
        />

        <button
          onClick={submit}
          disabled={submitting || !rating}
          className="w-full h-12 rounded-2xl bg-gradient-accent text-accent-foreground font-display font-bold text-sm uppercase tracking-wider disabled:opacity-50 glow-accent"
        >
          {submitting ? t('feedback.saving') : t('feedback.submit')}
        </button>
        <button onClick={onClose} className="w-full text-xs text-muted-foreground hover:text-foreground">
          {t('common.skip')}
        </button>
      </motion.div>
    </motion.div>
  );
}
