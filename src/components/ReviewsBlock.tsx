import { openExternal } from '@/lib/openExternal';
import { useEffect, useState } from 'react';
import { Star, Image as ImageIcon, Loader2, X, Flag, UserX } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';

// Reasons offered when reporting a review. App Store guideline 1.2 requires a
// reporting path for user-generated content; keeping the list short means people
// actually pick one instead of abandoning the flow.
// Keys only — the reason is stored on the report row and must not vary with the
// reporter's language. The wording lives in the locale files.
const REPORT_REASONS = ['offensive', 'harassment', 'spam', 'inaccurate', 'other'] as const;

interface Review {
  id: string;
  user_id: string;
  rating: number;
  body: string | null;
  photo_urls: string[];
  created_at: string;
}

interface Props {
  poiKey: string;
  poiName: string;
  city?: string;
}

const ReviewsBlock = ({ poiKey, poiName, city }: Props) => {
  const { t } = useTranslation();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [me, setMe] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const [rating, setRating] = useState(5);
  const [body, setBody] = useState('');
  const [photos, setPhotos] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  // Hidden locally the moment a report or block lands, so the offending review
  // disappears immediately rather than after a moderation round-trip.
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(new Set());
  const [blocked, setBlocked] = useState<Set<string>>(new Set());
  const [reporting, setReporting] = useState<Review | null>(null);

  const load = async () => {
    setLoading(true);
    const { data } = await supabase
      .from('poi_reviews')
      .select('id,user_id,rating,body,photo_urls,created_at')
      .eq('poi_key', poiKey)
      .order('created_at', { ascending: false })
      .limit(20);
    setReviews((data as Review[]) || []);
    setLoading(false);
  };

  const loadModeration = async (uid: string) => {
    const [{ data: blocks }, { data: reports }] = await Promise.all([
      supabase.from('user_blocks').select('blocked_id').eq('blocker_id', uid),
      supabase.from('content_reports').select('content_id').eq('reporter_id', uid).eq('content_type', 'poi_review'),
    ]);
    setBlocked(new Set((blocks || []).map((b: any) => b.blocked_id)));
    setHiddenIds(new Set((reports || []).map((r: any) => r.content_id)));
  };

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const uid = data.user?.id ?? null;
      setMe(uid);
      if (uid) loadModeration(uid);
    });
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poiKey]);

  const report = async (r: Review, reason: string) => {
    if (!me) { toast.error(t('reviewsBlock.signInReport')); return; }
    setReporting(null);
    setHiddenIds((s) => new Set(s).add(r.id));
    const { error } = await supabase.from('content_reports').insert({
      reporter_id: me, content_type: 'poi_review', content_id: r.id,
      reported_user_id: r.user_id, reason,
    });
    // A duplicate report is not a failure — the review is already hidden and
    // already queued, so don't nag the reporter about it.
    if (error && !error.message.includes('duplicate')) {
      toast.error(t('reviewsBlock.reportFailed'));
      setHiddenIds((s) => { const n = new Set(s); n.delete(r.id); return n; });
      return;
    }
    toast.success('Reported. We review these within 24 hours.');
  };

  const block = async (r: Review) => {
    if (!me) { toast.error(t('reviewsBlock.signInBlock')); return; }
    setReporting(null);
    setBlocked((s) => new Set(s).add(r.user_id));
    const { error } = await supabase.from('user_blocks').insert({ blocker_id: me, blocked_id: r.user_id });
    if (error && !error.message.includes('duplicate')) {
      toast.error(t('reviewsBlock.blockFailed'));
      setBlocked((s) => { const n = new Set(s); n.delete(r.user_id); return n; });
      return;
    }
    toast.success(t('reviewsBlock.blocked'));
  };

  const handlePhotos = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 3);
    setPhotos(files);
  };

  const submit = async () => {
    if (!me) { toast.error(t('reviewsBlock.signInWrite')); return; }
    setSubmitting(true);
    try {
      const photo_urls: string[] = [];
      for (const f of photos) {
        const path = `${me}/${Date.now()}-${f.name.replace(/[^a-z0-9.]/gi, '_')}`;
        const { error: upErr } = await supabase.storage.from('review-photos').upload(path, f, { upsert: false });
        if (upErr) throw upErr;
        const { data } = supabase.storage.from('review-photos').getPublicUrl(path);
        photo_urls.push(data.publicUrl);
      }
      const { error } = await supabase.from('poi_reviews').insert({
        user_id: me, poi_key: poiKey, poi_name: poiName, city, rating, body: body.trim() || null, photo_urls,
      });
      if (error) throw error;
      toast.success(t('reviewsBlock.posted'));
      setWriting(false); setBody(''); setRating(5); setPhotos([]);
      load();
    } catch (e: any) {
      toast.error(e.message || t('reviewsBlock.postFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  // Reported and blocked content drops out of the list *and* out of the average,
  // so a hidden review can't keep skewing the rating people see.
  const visible = reviews.filter((r) => !hiddenIds.has(r.id) && !blocked.has(r.user_id));
  const avg = visible.length ? (visible.reduce((a, r) => a + r.rating, 0) / visible.length).toFixed(1) : null;

  return (
    <div className="mt-6">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-display font-bold text-foreground uppercase tracking-wider flex items-center gap-2">
          {t('reviewsBlock.reviews')}
          {avg && <span className="px-2 py-0.5 rounded-full bg-coral-light text-accent text-[10px] flex items-center gap-1"><Star className="w-2.5 h-2.5 fill-accent" /> {avg} · {visible.length}</span>}
        </h3>
        {!writing && (
          <button onClick={() => setWriting(true)} className="text-[11px] font-bold text-accent">
            {t('reviewsBlock.write')}
          </button>
        )}
      </div>

      {writing && (
        <div className="rounded-xl border border-border bg-secondary/30 p-3 space-y-3 mb-3">
          <div className="flex items-center justify-between">
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} onClick={() => setRating(n)} aria-label={t('reviewsBlock.stars', { n })}>
                  <Star className={`w-5 h-5 ${n <= rating ? 'fill-accent text-accent' : 'text-muted-foreground'}`} />
                </button>
              ))}
            </div>
            <button onClick={() => setWriting(false)} className="text-muted-foreground"><X className="w-4 h-4" /></button>
          </div>
          <textarea
            value={body} onChange={(e) => setBody(e.target.value)}
            placeholder={t('reviewsBlock.placeholder')}
            className="w-full min-h-[72px] rounded-lg bg-background border border-border p-2.5 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-ring/30"
          />
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer hover:text-foreground">
              <ImageIcon className="w-3.5 h-3.5" />
              {photos.length ? t('reviewsBlock.photoCount', { n: photos.length }) : t('reviewsBlock.addPhotos')}
              <input type="file" accept="image/*" multiple className="hidden" onChange={handlePhotos} />
            </label>
            <button
              onClick={submit} disabled={submitting}
              className="h-9 px-4 rounded-lg bg-gradient-accent text-accent-foreground text-xs font-bold disabled:opacity-60 flex items-center gap-1.5"
            >
              {submitting && <Loader2 className="w-3 h-3 animate-spin" />} {t('reviewsBlock.post')}
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="py-6 flex justify-center"><Loader2 className="w-4 h-4 animate-spin text-muted-foreground" /></div>
      ) : visible.length === 0 ? (
        <p className="text-xs text-muted-foreground py-3">{t('reviewsBlock.beFirst')}</p>
      ) : (
        <div className="space-y-3">
          {visible.map((r) => (
            <div key={r.id} className="rounded-xl border border-border bg-card p-3">
              <div className="flex items-center gap-1 mb-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star key={n} className={`w-3 h-3 ${n <= r.rating ? 'fill-accent text-accent' : 'text-muted-foreground/30'}`} />
                ))}
                <span className="text-[10px] text-muted-foreground ml-auto">{new Date(r.created_at).toLocaleDateString()}</span>
                {r.user_id !== me && (
                  <button
                    onClick={() => setReporting(r)}
                    aria-label={t('reviewsBlock.reportOne')}
                    className="ml-1 text-muted-foreground hover:text-foreground p-0.5"
                  >
                    <Flag className="w-3 h-3" />
                  </button>
                )}
              </div>
              {r.body && <p className="text-xs text-foreground leading-relaxed">{r.body}</p>}
              {r.photo_urls?.length > 0 && (
                <div className="flex gap-2 mt-2 overflow-x-auto">
                  {r.photo_urls.map((u) => (
                    <button key={u} type="button" onClick={() => void openExternal(u)} className="block w-20 h-20 rounded-lg overflow-hidden flex-shrink-0">
                      <img src={u} alt="" className="w-full h-full object-cover"  loading="lazy" decoding="async" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {reporting && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-background/70 backdrop-blur-sm"
          onClick={() => setReporting(null)}
          role="dialog"
          aria-modal="true"
          aria-label={t('reviewsBlock.reportAria')}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[480px] rounded-t-3xl border-t border-x border-border bg-card p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-display font-bold text-foreground">{t('reviewsBlock.reportTitle')}</h4>
              <button onClick={() => setReporting(null)} aria-label="Close" className="text-muted-foreground"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-xs text-muted-foreground">
              {t('reviewsBlock.reportHelp')}
            </p>
            <div className="space-y-1.5">
              {REPORT_REASONS.map((key) => (
                <button
                  key={key}
                  onClick={() => report(reporting, key)}
                  className="w-full text-left px-3 py-2.5 rounded-xl border border-border surface-2 text-xs text-foreground hover:border-accent/60"
                >
                  {t(`reviewsBlock.reasons.${key}`)}
                </button>
              ))}
            </div>
            <button
              onClick={() => block(reporting)}
              className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-destructive/40 text-xs font-bold text-destructive"
            >
              <UserX className="w-3.5 h-3.5" /> {t('reviewsBlock.blockUser')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ReviewsBlock;
