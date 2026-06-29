import { useEffect, useState } from 'react';
import { Star, Image as ImageIcon, Loader2, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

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
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [me, setMe] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const [rating, setRating] = useState(5);
  const [body, setBody] = useState('');
  const [photos, setPhotos] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);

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

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setMe(data.user?.id ?? null));
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poiKey]);

  const handlePhotos = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 3);
    setPhotos(files);
  };

  const submit = async () => {
    if (!me) { toast.error('Please sign in to write a review'); return; }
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
      toast.success('Review posted');
      setWriting(false); setBody(''); setRating(5); setPhotos([]);
      load();
    } catch (e: any) {
      toast.error(e.message || 'Could not post review');
    } finally {
      setSubmitting(false);
    }
  };

  const avg = reviews.length ? (reviews.reduce((a, r) => a + r.rating, 0) / reviews.length).toFixed(1) : null;

  return (
    <div className="mt-6">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-display font-bold text-foreground uppercase tracking-wider flex items-center gap-2">
          Reviews
          {avg && <span className="px-2 py-0.5 rounded-full bg-coral-light text-accent text-[10px] flex items-center gap-1"><Star className="w-2.5 h-2.5 fill-accent" /> {avg} · {reviews.length}</span>}
        </h3>
        {!writing && (
          <button onClick={() => setWriting(true)} className="text-[11px] font-bold text-accent">
            Write review
          </button>
        )}
      </div>

      {writing && (
        <div className="rounded-xl border border-border bg-secondary/30 p-3 space-y-3 mb-3">
          <div className="flex items-center justify-between">
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} onClick={() => setRating(n)} aria-label={`${n} stars`}>
                  <Star className={`w-5 h-5 ${n <= rating ? 'fill-accent text-accent' : 'text-muted-foreground'}`} />
                </button>
              ))}
            </div>
            <button onClick={() => setWriting(false)} className="text-muted-foreground"><X className="w-4 h-4" /></button>
          </div>
          <textarea
            value={body} onChange={(e) => setBody(e.target.value)}
            placeholder="Share your experience…"
            className="w-full min-h-[72px] rounded-lg bg-background border border-border p-2.5 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-ring/30"
          />
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer hover:text-foreground">
              <ImageIcon className="w-3.5 h-3.5" />
              {photos.length ? `${photos.length} photo(s)` : 'Add photos'}
              <input type="file" accept="image/*" multiple className="hidden" onChange={handlePhotos} />
            </label>
            <button
              onClick={submit} disabled={submitting}
              className="h-9 px-4 rounded-lg bg-gradient-accent text-accent-foreground text-xs font-bold disabled:opacity-60 flex items-center gap-1.5"
            >
              {submitting && <Loader2 className="w-3 h-3 animate-spin" />} Post
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="py-6 flex justify-center"><Loader2 className="w-4 h-4 animate-spin text-muted-foreground" /></div>
      ) : reviews.length === 0 ? (
        <p className="text-xs text-muted-foreground py-3">Be the first to review this place.</p>
      ) : (
        <div className="space-y-3">
          {reviews.map((r) => (
            <div key={r.id} className="rounded-xl border border-border bg-card p-3">
              <div className="flex items-center gap-1 mb-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star key={n} className={`w-3 h-3 ${n <= r.rating ? 'fill-accent text-accent' : 'text-muted-foreground/30'}`} />
                ))}
                <span className="text-[10px] text-muted-foreground ml-auto">{new Date(r.created_at).toLocaleDateString()}</span>
              </div>
              {r.body && <p className="text-xs text-foreground leading-relaxed">{r.body}</p>}
              {r.photo_urls?.length > 0 && (
                <div className="flex gap-2 mt-2 overflow-x-auto">
                  {r.photo_urls.map((u) => (
                    <a key={u} href={u} target="_blank" rel="noreferrer" className="block w-20 h-20 rounded-lg overflow-hidden flex-shrink-0">
                      <img src={u} alt="" className="w-full h-full object-cover"  loading="lazy" decoding="async" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ReviewsBlock;
