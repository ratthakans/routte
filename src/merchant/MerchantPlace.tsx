import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Loader2, Wand2, Send, CheckCircle2, Clock3, XCircle, ChevronRight, Tag, Mic } from 'lucide-react';
import {
  getMyPlace, updateMyPlace, structureStory, getStorySubmissions, submitStory,
  type MyPlace, type StoryDraft, type StorySubmission,
} from '@/lib/merchant';
import { track } from '@/lib/analytics';
import { haptic } from '@/lib/haptic';
import MerchantNav from './MerchantNav';
import { useMyVenue } from './useMyVenue';
import { EXPERIENCE_MOODS, BEST_TIMES, GOOD_FOR } from '@/lib/experience';
import { errorText } from './errors';
import LoadError from './LoadError';

const MOODS: readonly string[] = EXPERIENCE_MOODS;
const TIMES: readonly string[] = BEST_TIMES;

/**
 * My Place — the facts (hours, phone…) a venue edits directly, and the story
 * it tells Routte. The story goes to a curator first: the one thing Routte
 * sells is that its reasons are true, so venue copy is read before any
 * traveller does.
 */
const MerchantPlace = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { venue, userId, error: venueError, retry: retryVenue } = useMyVenue();
  const [place, setPlace] = useState<MyPlace | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [subs, setSubs] = useState<StorySubmission[] | null>([]);
  const [facts, setFacts] = useState({ opening_hours: '', phone: '', price_range: '', website: '', social_url: '' });
  const [savingFacts, setSavingFacts] = useState(false);

  const [raw, setRaw] = useState('');
  const [draft, setDraft] = useState<StoryDraft | null>(null);
  const [structuring, setStructuring] = useState(false);
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    if (!venue) return;
    try {
      const p = await getMyPlace(venue.id);
      setPlace(p);
      setFacts({
        opening_hours: p.opening_hours || '', phone: p.phone || '', price_range: p.price_range || '',
        website: p.website || '', social_url: p.social_url || '',
      });
      setLoadFailed(false);
    } catch { setLoadFailed(true); }
    getStorySubmissions(venue.id).then(setSubs).catch(() => setSubs([]));
  }, [venue, t]);

  useEffect(() => { load(); }, [load]);

  const saveFacts = async () => {
    if (!venue) return;
    setSavingFacts(true);
    const res = await updateMyPlace(venue.id, facts);
    setSavingFacts(false);
    if (res.unavailable) { toast(t('merchant.place.soon')); return; }
    if (!res.ok) { toast.error(errorText(t, res.error, 'merchant.place.saveFailed')); return; }
    haptic('success');
    toast.success(t('merchant.place.saved'));
  };

  const helpMeWrite = async () => {
    if (!venue || raw.trim().length < 20) { toast(t('merchant.place.tooShort')); return; }
    setStructuring(true);
    const d = await structureStory(venue.id, raw);
    setStructuring(false);
    if (d.error || !d.story) {
      // The engine being unavailable must not stop a venue telling its story —
      // their own words go to review as they are.
      setDraft({ story: raw.trim(), moods: [], best_time: [] });
      toast(t('merchant.place.structureFallback'));
      return;
    }
    setDraft(d);
  };

  const send = async () => {
    if (!venue || !userId || !draft) return;
    if (draft.story.trim().length < 40) { toast(t('merchant.place.tooShort')); return; }
    setSending(true);
    const res = await submitStory(venue.id, userId, draft);
    setSending(false);
    if (res.unavailable) { toast(t('merchant.place.soon')); return; }
    if (!res.ok) { toast.error(errorText(t, res.error, 'merchant.place.sendFailed')); return; }
    haptic('success');
    track('story_submitted', { has_host: !!draft.host_name, moods: draft.moods?.length ?? 0 });
    toast.success(t('merchant.place.sent'));
    setDraft(null);
    setRaw('');
    load();
  };

  const latest = subs && subs[0];
  const toggle = (list: string[] | undefined, v: string, max: number) => {
    const cur = list || [];
    return cur.includes(v) ? cur.filter((x) => x !== v) : cur.length >= max ? cur : [...cur, v];
  };

  // A plain function, not a component: a component declared in render is a
  // new type every keystroke, so React would remount the input and drop focus
  // after each letter.
  const field = (k: keyof typeof facts, label: string, placeholder?: string) => (
    <label key={k} className="block">
      <span className="text-xs font-semibold text-muted-foreground">{label}</span>
      <input
        value={facts[k]}
        onChange={(e) => setFacts((f) => ({ ...f, [k]: e.target.value }))}
        placeholder={placeholder}
        className="mt-1 w-full h-11 px-3 rounded-xl border border-border bg-background text-base focus:outline-none focus:ring-2 focus:ring-ring/30"
      />
    </label>
  );

  if (!place) {
    return (
      <div className="min-h-screen bg-background safe-area-top flex items-center justify-center">
        {loadFailed || venueError
          ? <LoadError message={t('merchant.place.loadFailedBody')} onRetry={() => { setLoadFailed(false); if (venueError) retryVenue(); else load(); }} />
          : <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />}
        <MerchantNav />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background safe-area-top pb-[calc(7rem+env(safe-area-inset-bottom))]">
      <div className="w-full max-w-[480px] mx-auto px-5">
        <header className="pt-5">
          <h1 className="text-lg font-display font-bold text-foreground">{t('merchant.nav.place')}</h1>
          <p className="text-xs font-mono-data uppercase tracking-[0.22em] text-accent">{place.name}{place.city ? ` · ${place.city}` : ''}</p>
        </header>

        {/* ── The story ─────────────────────────────────────────────── */}
        <section className="mt-5 rounded-2xl border border-border surface-2 p-4">
          <h2 className="text-base font-display font-bold text-foreground">{t('merchant.place.storyTitle')}</h2>
          <p className="text-[12px] text-muted-foreground mt-1 leading-snug">{t('merchant.place.storySub')}</p>

          {place.story && (
            <div className="mt-3 rounded-xl border-l-2 border-accent/60 bg-background/60 px-3 py-2.5">
              <p className="text-xs font-mono-data font-bold uppercase tracking-[0.18em] text-accent">{t('merchant.place.liveStory')}</p>
              <p className="text-[13px] text-foreground/90 mt-1 leading-snug">{place.story}</p>
              {place.host_name && (
                <p className="text-xs text-muted-foreground mt-1.5">
                  — {place.host_name}{place.host_role ? `, ${place.host_role}` : ''}{place.since_year ? ` · ${t('merchant.place.since', { year: place.since_year })}` : ''}
                </p>
              )}
            </div>
          )}

          {latest && latest.status !== 'approved' && (
            <div className={`mt-3 rounded-xl px-3 py-2.5 text-[12px] flex items-start gap-2 ${
              latest.status === 'pending' ? 'bg-amber-400/10 text-foreground' : 'bg-destructive/10 text-foreground'
            }`}>
              {latest.status === 'pending' ? <Clock3 className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" /> : <XCircle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />}
              <span>
                {latest.status === 'pending' ? t('merchant.place.pending') : t('merchant.place.rejected')}
                {latest.review_note && latest.review_note !== 'superseded' ? <span className="block text-muted-foreground mt-0.5">“{latest.review_note}”</span> : null}
              </span>
            </div>
          )}
          {latest && latest.status === 'approved' && !place.story && (
            <p className="mt-3 text-[12px] text-emerald-500 flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" /> {t('merchant.place.approved')}</p>
          )}

          {!draft ? (
            <>
              <textarea
                value={raw}
                onChange={(e) => setRaw(e.target.value)}
                rows={5}
                maxLength={2000}
                placeholder={t('merchant.place.rawPlaceholder')}
                className="mt-3 w-full px-3 py-2.5 rounded-xl border border-border bg-background text-base leading-snug focus:outline-none focus:ring-2 focus:ring-ring/30 resize-none"
              />
              <p className="mt-1.5 text-xs text-muted-foreground flex items-center gap-1.5">
                <Mic className="w-3.5 h-3.5" /> {t('merchant.place.dictateHint')}
              </p>
              <button
                onClick={helpMeWrite}
                disabled={structuring || raw.trim().length < 20}
                className="mt-3 w-full h-12 rounded-xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {structuring ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                {structuring ? t('merchant.place.structuring') : t('merchant.place.helpMeWrite')}
              </button>
            </>
          ) : (
            <div className="mt-3 space-y-3">
              <p className="text-xs text-muted-foreground">{t('merchant.place.draftHint')}</p>
              <textarea
                value={draft.story}
                onChange={(e) => setDraft({ ...draft, story: e.target.value })}
                rows={5}
                maxLength={1200}
                className="w-full px-3 py-2.5 rounded-xl border border-border bg-background text-base leading-snug focus:outline-none focus:ring-2 focus:ring-ring/30 resize-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <input value={draft.host_name || ''} onChange={(e) => setDraft({ ...draft, host_name: e.target.value })}
                  placeholder={t('merchant.place.hostName')} maxLength={80}
                  className="h-11 px-3 rounded-xl border border-border bg-background text-base" />
                <input value={draft.host_role || ''} onChange={(e) => setDraft({ ...draft, host_role: e.target.value })}
                  placeholder={t('merchant.place.hostRole')} maxLength={80}
                  className="h-11 px-3 rounded-xl border border-border bg-background text-base" />
              </div>
              <input value={draft.since_year ?? ''} inputMode="numeric"
                onChange={(e) => { const n = parseInt(e.target.value, 10); setDraft({ ...draft, since_year: Number.isFinite(n) ? n : null }); }}
                placeholder={t('merchant.place.sinceYear')}
                className="w-full h-11 px-3 rounded-xl border border-border bg-background text-base" />
              {/* The things a regular would tell you — each optional, each reviewed. */}
              {([
                ['order_this', 200],
                ['insider_tip', 280],
                ['best_moment', 200],
                ['avoid_when', 200],
              ] as const).map(([k, max]) => (
                <label key={k} className="block">
                  <span className="text-xs font-semibold text-muted-foreground">{t(`merchant.place.v2.${k}`)}</span>
                  <input value={(draft[k] as string | null | undefined) || ''} maxLength={max}
                    onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
                    placeholder={t(`merchant.place.v2.${k}Placeholder`)}
                    className="mt-1 w-full h-11 px-3 rounded-xl border border-border bg-background text-base" />
                </label>
              ))}
              <div>
                <p className="text-xs font-semibold text-muted-foreground mb-1.5">{t('merchant.place.v2.good_for')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {GOOD_FOR.map((m) => {
                    const on = draft.good_for?.includes(m);
                    return (
                      <button key={m} type="button" onClick={() => setDraft({ ...draft, good_for: toggle(draft.good_for, m, 4) })}
                        className={`h-8 px-3 rounded-full text-[12px] font-semibold border ${on ? 'bg-gradient-accent text-accent-foreground border-transparent' : 'border-border text-foreground/80'}`}>
                        {t(`merchant.place.goodFor.${m}`)}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold text-muted-foreground mb-1.5">{t('merchant.place.moods')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {MOODS.map((m) => {
                    const on = draft.moods?.includes(m);
                    return (
                      <button key={m} type="button" onClick={() => setDraft({ ...draft, moods: toggle(draft.moods, m, 3) })}
                        className={`h-8 px-3 rounded-full text-[12px] font-semibold border ${on ? 'bg-gradient-accent text-accent-foreground border-transparent' : 'border-border text-foreground/80'}`}>
                        {t(`merchant.place.mood.${m}`)}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold text-muted-foreground mb-1.5">{t('merchant.place.bestTime')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {TIMES.map((m) => {
                    const on = draft.best_time?.includes(m);
                    return (
                      <button key={m} type="button" onClick={() => setDraft({ ...draft, best_time: toggle(draft.best_time, m, 2) })}
                        className={`h-8 px-3 rounded-full text-[12px] font-semibold border ${on ? 'bg-gradient-accent text-accent-foreground border-transparent' : 'border-border text-foreground/80'}`}>
                        {t(`merchant.place.time.${m}`)}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex gap-2 pt-1">
                <button onClick={() => setDraft(null)} className="flex-1 h-12 rounded-xl border border-border text-sm font-bold text-foreground">
                  {t('merchant.place.back')}
                </button>
                <button onClick={send} disabled={sending}
                  className="flex-[2] h-12 rounded-xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60">
                  {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} {t('merchant.place.sendForReview')}
                </button>
              </div>
            </div>
          )}
        </section>

        {/* ── Offer for Routte guests (perks) ───────────────────────── */}
        <button
          onClick={() => navigate('/deals')}
          className="mt-3 w-full rounded-2xl border border-border surface-2 p-4 flex items-center gap-3 text-left hover:border-accent/40 transition-colors"
        >
          <span className="w-10 h-10 rounded-xl bg-coral-light text-accent flex items-center justify-center shrink-0"><Tag className="w-5 h-5" /></span>
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-display font-bold text-foreground">{t('merchant.place.offerTitle')}</span>
            <span className="block text-xs text-muted-foreground mt-0.5">{t('merchant.place.offerSub')}</span>
          </span>
          <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
        </button>

        {/* ── The facts ─────────────────────────────────────────────── */}
        <section className="mt-3 rounded-2xl border border-border surface-2 p-4 space-y-3">
          <h2 className="text-base font-display font-bold text-foreground">{t('merchant.place.factsTitle')}</h2>
          {field('opening_hours', t('merchant.place.hours'), t('merchant.place.hoursPlaceholder'))}
          {field('phone', t('merchant.place.phone'))}
          {field('price_range', t('merchant.place.price'), '฿ – ฿฿฿')}
          {field('website', t('merchant.place.website'), 'https://')}
          {field('social_url', t('merchant.place.social'), 'https://')}
          <button onClick={saveFacts} disabled={savingFacts}
            className="w-full h-12 rounded-xl border border-border bg-background text-sm font-bold text-foreground flex items-center justify-center gap-2 disabled:opacity-60">
            {savingFacts && <Loader2 className="w-4 h-4 animate-spin" />} {t('merchant.place.saveFacts')}
          </button>
        </section>
      </div>
      <MerchantNav />
    </div>
  );
};

export default MerchantPlace;
