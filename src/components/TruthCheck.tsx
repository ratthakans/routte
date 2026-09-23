import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ThumbsUp, ThumbsDown, Check, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { interactionPoiId } from '@/lib/interactions';
import { haptic } from '@/lib/haptic';
import { track } from '@/lib/analytics';
import type { RouteStop } from '@/data/mockData';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * "Does this match what you found?" Replaces star reviews: Routte doesn't
 * rank places by how many stars they collect, it promises a reason — so the
 * useful question is whether the reason was true. A "no" goes to the admin
 * Stories queue with the traveller's note.
 */
const TruthCheck = ({ stop }: { stop: RouteStop }) => {
  const { t } = useTranslation();
  const poiKey = interactionPoiId(stop as any);
  const [answer, setAnswer] = useState<boolean | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [signedIn, setSignedIn] = useState(true);

  // Remember an earlier answer for this place.
  useEffect(() => {
    if (!poiKey) return;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setSignedIn(false); return; }
      const { data } = await (supabase as any).from('story_feedback')
        .select('matched, note').eq('poi_key', poiKey).eq('user_id', user.id).maybeSingle();
      if (data) { setAnswer(data.matched); setNote(data.note || ''); setSent(true); }
    })();
  }, [poiKey]);

  if (!poiKey || !signedIn || (!stop.why && !stop.story)) return null;

  const save = async (matched: boolean, withNote?: string) => {
    setBusy(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setBusy(false); setSignedIn(false); return; }
    const dbId = poiKey.startsWith('db:') ? poiKey.slice(3) : null;
    const { error } = await (supabase as any).from('story_feedback').upsert({
      poi_key: poiKey,
      poi_id: dbId && UUID_RE.test(dbId) ? dbId : null,
      user_id: user.id,
      matched,
      note: withNote?.trim() ? withNote.trim().slice(0, 280) : null,
      why_text: stop.why?.slice(0, 400) || null,
      story_text: stop.story?.slice(0, 1300) || null,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id,poi_key' });
    setBusy(false);
    if (error) return;
    haptic('light');
    track('feedback_submitted', { kind: 'truth_check', matched });
    setSent(true);
  };

  const choose = (matched: boolean) => {
    setAnswer(matched);
    setSent(false);
    if (matched) void save(true);
  };

  return (
    <section className="rounded-2xl border border-border surface-2 p-4">
      <p className="text-sm font-display font-bold text-foreground">{t('stop.truthQuestion')}</p>
      <p className="text-[11px] text-muted-foreground mt-0.5">{t('stop.truthSub')}</p>
      <div className="mt-3 flex gap-2">
        <button
          onClick={() => choose(true)}
          aria-pressed={answer === true}
          className={`flex-1 h-10 rounded-xl border text-[13px] font-bold inline-flex items-center justify-center gap-1.5 ${answer === true ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-500' : 'border-border text-foreground/80'}`}
        >
          <ThumbsUp className="w-4 h-4" /> {t('stop.truthYes')}
        </button>
        <button
          onClick={() => choose(false)}
          aria-pressed={answer === false}
          className={`flex-1 h-10 rounded-xl border text-[13px] font-bold inline-flex items-center justify-center gap-1.5 ${answer === false ? 'bg-destructive/15 border-destructive/50 text-destructive' : 'border-border text-foreground/80'}`}
        >
          <ThumbsDown className="w-4 h-4" /> {t('stop.truthNo')}
        </button>
      </div>
      {answer === false && !sent && (
        <form onSubmit={(e) => { e.preventDefault(); void save(false, note); }} className="mt-3 flex gap-2">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={280}
            placeholder={t('stop.truthNotePlaceholder')}
            aria-label={t('stop.truthNotePlaceholder')}
            className="flex-1 min-w-0 h-10 px-3 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring/30"
          />
          <button type="submit" disabled={busy} className="h-10 px-4 rounded-xl bg-gradient-accent text-accent-foreground text-[13px] font-bold disabled:opacity-60">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : t('common.send')}
          </button>
        </form>
      )}
      {sent && (
        <p className="mt-2 text-[12px] text-muted-foreground inline-flex items-center gap-1.5">
          <Check className="w-3.5 h-3.5 text-accent" /> {answer ? t('stop.truthThanksYes') : t('stop.truthThanksNo')}
        </p>
      )}
    </section>
  );
};

export default TruthCheck;
