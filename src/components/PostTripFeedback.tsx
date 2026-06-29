import { useState } from 'react';
import { motion } from 'framer-motion';
import { Star, X, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { track } from '@/lib/analytics';

interface Props {
  routeId: string;
  city?: string;
  persona?: string;
  onClose: () => void;
}

const SENTIMENT_TAGS = [
  { id: 'hidden_gem', label: '💎 Hidden gem' },
  { id: 'authentic', label: '🌿 Authentic' },
  { id: 'scenic', label: '📸 Scenic' },
  { id: 'tasty', label: '🍜 Tasty' },
  { id: 'crowded', label: '🚶 Crowded' },
  { id: 'overrated', label: '😐 Overrated' },
  { id: 'pricey', label: '💸 Pricey' },
  { id: 'cozy', label: '🛋️ Cozy' },
];

const PACE_OPTIONS: { id: 'too_slow' | 'just_right' | 'too_rushed'; label: string }[] = [
  { id: 'too_slow', label: 'Too chill' },
  { id: 'just_right', label: 'Just right' },
  { id: 'too_rushed', label: 'Too rushed' },
];

export default function PostTripFeedback({ routeId, city, persona, onClose }: Props) {
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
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
      toast.error('Please rate your trip');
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
      toast.success('Thanks! Your feedback trains your AI.', { description: '+15 XP' });
      onClose();
    } catch (e) {
      console.error(e);
      toast.error('Could not save feedback');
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
            <h2 className="text-base font-display font-bold">How was your ROUTTE?</h2>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full surface-2 flex items-center justify-center" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs text-muted-foreground -mt-1">30 sec — feeds your AI for smarter routes next time.</p>

        {/* Star rating */}
        <div className="flex items-center justify-center gap-1.5 py-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              onMouseEnter={() => setHoverRating(n)}
              onMouseLeave={() => setHoverRating(0)}
              onClick={() => setRating(n)}
              className="p-1"
              aria-label={`${n} star`}
            >
              <Star
                className={`w-8 h-8 transition-all ${
                  (hoverRating || rating) >= n ? 'fill-accent text-accent scale-110' : 'text-muted-foreground/40'
                }`}
              />
            </button>
          ))}
        </div>

        {/* Sentiment tags */}
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">Vibes</p>
          <div className="flex flex-wrap gap-1.5">
            {SENTIMENT_TAGS.map((t) => (
              <button
                key={t.id}
                onClick={() => toggleTag(t.id)}
                className={`px-2.5 py-1.5 rounded-full text-xs font-medium border transition-all ${
                  tags.includes(t.id)
                    ? 'bg-gradient-accent text-accent-foreground border-transparent'
                    : 'border-border text-foreground hover:bg-secondary'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Pace */}
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">Pace</p>
          <div className="flex gap-1.5">
            {PACE_OPTIONS.map((p) => (
              <button
                key={p.id}
                onClick={() => setPace(p.id)}
                className={`flex-1 h-10 rounded-xl text-xs font-medium border transition-all ${
                  pace === p.id
                    ? 'bg-gradient-accent text-accent-foreground border-transparent'
                    : 'border-border text-foreground'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Optional text */}
        <textarea
          value={freeText}
          onChange={(e) => setFreeText(e.target.value)}
          placeholder="Anything that surprised you? (optional)"
          rows={2}
          maxLength={280}
          className="w-full p-3 rounded-xl border border-border bg-background text-sm resize-none focus:outline-none focus:border-accent"
        />

        <button
          onClick={submit}
          disabled={submitting || !rating}
          className="w-full h-12 rounded-2xl bg-gradient-accent text-accent-foreground font-display font-bold text-sm uppercase tracking-wider disabled:opacity-50 glow-accent"
        >
          {submitting ? 'Saving…' : 'Submit & earn 15 XP'}
        </button>
        <button onClick={onClose} className="w-full text-xs text-muted-foreground hover:text-foreground">
          Skip
        </button>
      </motion.div>
    </motion.div>
  );
}
