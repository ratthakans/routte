import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowRight, Camera, Ear, ExternalLink, ImageUp, Loader2, MapPin, Search, Star } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { fetchAll } from '@/lib/fetchAll';
import { resolvePhotoUrl } from '@/lib/photoUrl';
import { isHttpUrl } from '@/admin/util';
import { StoryFields } from '@/admin/StoryFields';
import { cleanSample, type SampleStoryText } from '@/lib/sampleStories';
import { useConfirm } from '@/admin/useConfirm';
import {
  first300Status, hasLocalStory, hasOwnPhoto, isPlacePhotoProxy, photoFileProblem, storyPayload, uploadPoiPhoto,
  type First300Status, type StoryForm,
} from '@/admin/poiStory';

/**
 * The First 300 — the real Chiang Mai places the curate-city run activated
 * with a Google photo and interim facts. The team visits each one, listens,
 * writes down what a local said, and replaces the photo with our own.
 * Saving a story is all it takes: the engine sees the new basis fingerprint
 * and retires the interim write-up on its own.
 */
const TARGET = 300;

// The generated types lag the experience columns, as on the other admin pages.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const poisTable = () => (supabase as any).from('pois');

const FIELDS = 'id,name,name_th,category,district,rating,reviews,photo_url,google_maps_url,lat,lng,story,story_source,story_updated_at,host_name,host_role,since_year,best_moment,order_this,insider_tip,avoid_when,good_for,sample:source_data->sample_story';

interface Place extends StoryForm {
  id: string;
  name: string;
  name_th: string | null;
  category: string;
  district: string | null;
  rating: number | null;
  reviews: number | null;
  photo_url: string | null;
  google_maps_url: string | null;
  lat: number;
  lng: number;
  story_updated_at: string | null;
  /** source_data.sample_story — a labelled SAMPLE, inspiration only, never saved as is */
  sample?: unknown;
}

type StatusFilter = 'all' | 'not_visited' | 'listened' | 'needs_photo' | 'photo_replaced';
const STATUS_FILTERS: { v: StatusFilter; label: string }[] = [
  { v: 'all', label: 'All statuses' },
  { v: 'not_visited', label: 'Not visited' },
  { v: 'listened', label: 'Listened' },
  { v: 'needs_photo', label: 'Listened · still Google photo' },
  { v: 'photo_replaced', label: 'Photo replaced' },
];
const matchesStatus = (p: Place, f: StatusFilter) =>
  f === 'all' ? true
  : f === 'not_visited' ? !hasLocalStory(p) && !hasOwnPhoto(p.photo_url)
  : f === 'listened' ? hasLocalStory(p)
  : f === 'needs_photo' ? hasLocalStory(p) && !hasOwnPhoto(p.photo_url)
  : hasOwnPhoto(p.photo_url);

const STATUS_LABEL: Record<First300Status, string> = { not_visited: 'Not visited', listened: 'Listened', photo_replaced: 'Photo replaced' };
const STATUS_CLS: Record<First300Status, string> = {
  not_visited: 'bg-secondary text-muted-foreground',
  listened: 'bg-accent/15 text-accent',
  photo_replaced: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
};

/** A small proxy thumbnail instead of the 800px one stored on the row. */
const thumb = (url: string | null, w = 160): string | undefined => {
  const resolved = resolvePhotoUrl(url, w);
  if (!resolved || !isPlacePhotoProxy(resolved)) return resolved;
  try { const u = new URL(resolved); u.searchParams.set('w', String(w)); return u.toString(); } catch { return resolved; }
};

const Bar = ({ label, value, icon: Icon }: { label: string; value: number; icon: typeof Ear }) => (
  <div className="surface-1 border hairline rounded-xl p-4">
    <div className="flex items-center justify-between text-sm">
      <span className="inline-flex items-center gap-1.5 text-muted-foreground"><Icon className="w-4 h-4" /> {label}</span>
      <span className="font-mono-data"><strong className="text-foreground">{value}</strong> / {TARGET}</span>
    </div>
    <div className="mt-2 h-2 rounded-full bg-secondary overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={TARGET} aria-valuenow={value} aria-label={label}>
      <div className="h-full bg-gradient-accent transition-all" style={{ width: `${Math.min(100, (value / TARGET) * 100)}%` }} />
    </div>
  </div>
);

const AdminFirst300 = () => {
  const [params, setParams] = useSearchParams();
  const [rows, setRows] = useState<Place[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [category, setCategory] = useState('all');

  const load = async () => {
    setLoading(true);
    const { data, error } = await fetchAll<Place>(() => poisTable().select(FIELDS)
      .in('source', ['osm', 'google_import']).ilike('city', 'Chiang Mai%').eq('is_active', true).eq('curation_status', 'ready')
      .eq('source_data->curate->>status', 'activated')
      .order('name').order('id'));
    if (error) toast.error(error.message);
    setRows(data);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const listened = useMemo(() => rows.filter(hasLocalStory).length, [rows]);
  const ownPhotos = useMemo(() => rows.filter((r) => hasOwnPhoto(r.photo_url)).length, [rows]);
  const categories = useMemo(() => [...new Set(rows.map((r) => r.category).filter(Boolean))].sort(), [rows]);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) =>
      matchesStatus(r, status)
      && (category === 'all' || r.category === category)
      && (!needle || r.name.toLowerCase().includes(needle) || (r.name_th || '').toLowerCase().includes(needle)));
  }, [rows, q, status, category]);

  const openId = params.get('place');
  const open = openId ? rows.find((r) => r.id === openId) || null : null;
  const setOpen = (id: string | null) => setParams(id ? { place: id } : {}, { replace: true });
  const replaceRow = (next: Place) => setRows((rs) => rs.map((r) => (r.id === next.id ? next : r)));

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-muted-foreground">
          Places we're listening to one by one. Visit, listen, write down what a local tells you, then replace the Google photo with our own.
          {!loading && rows.length < TARGET && <> {rows.length} activated so far.</>}
        </p>
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        <Bar label="Listened" value={listened} icon={Ear} />
        <Bar label="Own photos" value={ownPhotos} icon={Camera} />
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} maxLength={80} placeholder="Search by name" className="pl-9" aria-label="Search by name" />
        </div>
        <Select value={status} onValueChange={(v) => setStatus(v as StatusFilter)}>
          <SelectTrigger className="sm:w-56" aria-label="Status"><SelectValue /></SelectTrigger>
          <SelectContent>{STATUS_FILTERS.map((s) => <SelectItem key={s.v} value={s.v}>{s.label}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger className="sm:w-48" aria-label="Category"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {categories.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {loading ? (
        <div className="text-center py-12 text-muted-foreground"><Loader2 className="w-5 h-5 animate-spin inline mr-2" /> Loading…</div>
      ) : list.length === 0 ? (
        <p className="text-center py-12 text-muted-foreground text-sm">{rows.length ? 'Nothing matches these filters.' : 'No activated Chiang Mai places yet.'}</p>
      ) : (
        <>
          <p className="text-[11px] text-muted-foreground">{list.length} of {rows.length} places</p>
          <div className="surface-1 border hairline rounded-xl divide-y hairline overflow-hidden">
            {list.map((r) => {
              const st = first300Status(r);
              return (
                <button key={r.id} onClick={() => setOpen(r.id)} className="w-full text-left px-3 py-2.5 flex items-center gap-3 hover:bg-secondary/40">
                  <div className="w-14 h-14 rounded-lg bg-secondary overflow-hidden shrink-0">
                    {r.photo_url && <img src={thumb(r.photo_url)} alt="" loading="lazy" className="w-full h-full object-cover" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold truncate">{r.name}{r.name_th && r.name_th !== r.name ? <span className="text-muted-foreground font-normal"> · {r.name_th}</span> : null}</p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {r.category}{r.district ? ` · ${r.district}` : ''}
                      {r.rating != null && <> · <Star className="w-3 h-3 inline -mt-0.5" /> {Number(r.rating).toFixed(1)}{r.reviews ? ` (${r.reviews})` : ''}</>}
                    </p>
                  </div>
                  <span className={`shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full ${STATUS_CLS[st]}`}>{STATUS_LABEL[st]}</span>
                  <ArrowRight className="w-4 h-4 text-muted-foreground shrink-0 hidden sm:block" />
                </button>
              );
            })}
          </div>
        </>
      )}

      <PlaceEditor place={open} onClose={() => setOpen(null)} onSaved={replaceRow} />
    </div>
  );
};

const PlaceEditor = ({ place, onClose, onSaved }: { place: Place | null; onClose: () => void; onSaved: (p: Place) => void }) => {
  const confirm = useConfirm();
  const [form, setForm] = useState<Place | null>(place);
  const [saving, setSaving] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // A new place resets the form; a save of the same place keeps the edits in sync.
  useEffect(() => { setForm(place); }, [place?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setFile(null); }, [place?.id]);
  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const pick = (f: File | undefined) => {
    if (fileRef.current) fileRef.current.value = '';
    if (!f) return;
    const problem = photoFileProblem(f);
    if (problem) { toast.error(problem); return; }
    setFile(f);
  };

  const save = async () => {
    if (!place || !form) return;
    setSaving(true);
    try {
      // Read the row as it is now, not as it was when the list loaded — a
      // teammate may have written this place's story in the meantime.
      const { data: live, error: readErr } = await poisTable().select('story,story_source').eq('id', place.id).single();
      if (readErr) throw readErr;
      const current = (live?.story || '').trim();
      const next = (form.story || '').trim();
      if (current && current !== next) {
        const someoneElse = current !== (place.story || '').trim();
        const msg = someoneElse
          ? 'Someone else saved a different story for this place since you opened it. Overwrite their story with yours?'
          : next ? 'This place already has a story. Replace it with the new one?' : 'This clears the existing story. Continue?';
        if (!(await confirm({ title: 'Save over the existing story?', description: msg, confirmLabel: 'Save story', destructive: true }))) return;
      }
      const verbatim = sampleVerbatim(form, place.sample);
      if (verbatim) { toast.error(`The ${verbatim} is still the sample word for word — rewrite it with what you heard there.`); return; }
      const payload = storyPayload(form, live || undefined);
      const { data, error } = await poisTable().update(payload).eq('id', place.id).select(FIELDS).single();
      if (error) throw error;
      onSaved(data as Place);
      setForm(data as Place);
      toast.success(hasLocalStory(data as Place) ? `${place.name} — listened` : 'Saved');
    } catch (e) {
      toast.error((e as { message?: string })?.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const replacePhoto = async () => {
    if (!place || !file) return;
    if (hasOwnPhoto(place.photo_url) && !(await confirm({ title: 'Replace our own photo?', description: 'This place already has our own photo.', confirmLabel: 'Replace photo', destructive: true }))) return;
    setUploading(true);
    try {
      const url = await uploadPoiPhoto(place.id, file);
      const { data, error } = await poisTable().update({ photo_url: url }).eq('id', place.id).select(FIELDS).single();
      if (error) throw error;
      onSaved(data as Place);
      setForm((f) => (f ? { ...f, photo_url: (data as Place).photo_url } : f));
      setFile(null);
      toast.success('Photo replaced');
    } catch (e) {
      toast.error((e as { message?: string })?.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const before = place ? resolvePhotoUrl(place.photo_url, 800) : undefined;
  const dirty = !!(place && form) && JSON.stringify(storyPayload(form, place)) !== JSON.stringify(storyPayload(place, place));
  const close = async () => {
    if (dirty && !(await confirm({ title: 'Discard the unsaved story?', confirmLabel: 'Discard', destructive: true }))) return;
    onClose();
  };

  return (
    <Sheet open={!!place} onOpenChange={(o) => { if (!o) close(); }}>
      <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
        {place && form && (
          <>
            <SheetHeader>
              <SheetTitle>{place.name}</SheetTitle>
              <SheetDescription>
                {place.category}{place.district ? ` · ${place.district}` : ''}
                {place.rating != null ? ` · Google ${Number(place.rating).toFixed(1)}${place.reviews ? ` (${place.reviews})` : ''}` : ''}
              </SheetDescription>
            </SheetHeader>
            <div className="mt-3 flex flex-wrap gap-2">
              <a href={`https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}`} target="_blank" rel="noreferrer"
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border hairline text-xs"><MapPin className="w-3.5 h-3.5" /> Go there</a>
              {isHttpUrl(place.google_maps_url) && (
                <a href={place.google_maps_url} target="_blank" rel="noreferrer"
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border hairline text-xs"><ExternalLink className="w-3.5 h-3.5" /> Google Maps</a>
              )}
            </div>

            <section className="mt-5 space-y-2">
              <p className="text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground">Photo</p>
              <div className="grid grid-cols-2 gap-2">
                <figure className="space-y-1">
                  <div className="aspect-[4/3] rounded-lg bg-secondary overflow-hidden">
                    {before && <img src={before} alt={`Current photo of ${place.name}`} className="w-full h-full object-cover" />}
                  </div>
                  <figcaption className="text-[10px] text-muted-foreground">Now · {hasOwnPhoto(place.photo_url) ? 'our photo' : 'Google photo'}</figcaption>
                </figure>
                <figure className="space-y-1">
                  <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading}
                    className="aspect-[4/3] w-full rounded-lg border border-dashed hairline overflow-hidden flex flex-col items-center justify-center gap-1 text-muted-foreground hover:border-accent/50">
                    {preview ? <img src={preview} alt="New photo preview" className="w-full h-full object-cover" />
                      : <><ImageUp className="w-5 h-5" /><span className="text-xs">Choose our photo</span></>}
                  </button>
                  <figcaption className="text-[10px] text-muted-foreground">{file ? 'After · not saved yet' : 'After'}</figcaption>
                </figure>
              </div>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/gif" className="hidden"
                onChange={(e) => pick(e.target.files?.[0])} />
              {file && (
                <div className="flex gap-2">
                  <Button size="sm" onClick={replacePhoto} disabled={uploading} className="gap-1.5">
                    {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />} Replace photo
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setFile(null)} disabled={uploading}>Cancel</Button>
                </div>
              )}
            </section>

            <section className="mt-6 space-y-3">
              <p className="text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground">
                What a local told us{place.story_updated_at ? ` · last saved ${new Date(place.story_updated_at).toLocaleDateString()}` : ''}
              </p>
              <p className="text-[11px] text-muted-foreground -mt-1">Only write what you heard there. Their words, not an ad — no "best", no "must-try".</p>
              {!hasLocalStory(place) && (
                <SampleDraft sample={place.sample} onUse={async (d) => {
                  if (hasLocalStory(form) && !(await confirm({ title: 'Replace what you have typed with the sample draft?', confirmLabel: 'Replace' }))) return;
                  setForm({ ...form, story: d.story, host_role: d.hostRole ?? null, best_moment: d.bestMoment ?? null, order_this: d.orderThis ?? null, insider_tip: d.insiderTip ?? null });
                }} />
              )}
              <StoryFields<Place> form={form} onChange={(next) => setForm(next)} />
            </section>

            <SheetFooter className="mt-6">
              <Button onClick={save} disabled={saving || !dirty} className="w-full gap-1.5">
                {saving && <Loader2 className="w-4 h-4 animate-spin" />} Save story
              </Button>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
};

/** Which field (if any) would be saved exactly as the sample wrote it, in either language. */
const sampleVerbatim = (form: StoryForm, sample: unknown): string | null => {
  const texts = (['en', 'th'] as const).map((l) => cleanSample(sample, l)).filter((x): x is SampleStoryText => !!x);
  const same = (a: string | null | undefined, b: string | undefined) => !!a && !!b && a.trim() === b.trim();
  for (const t of texts) {
    if (same(form.story, t.story)) return 'story';
    if (same(form.best_moment, t.bestMoment)) return 'best moment';
    if (same(form.order_this, t.orderThis)) return '"order this"';
    if (same(form.insider_tip, t.insiderTip)) return 'insider tip';
  }
  return null;
};

/**
 * The place's SAMPLE story (curate-city mode 'samples') as inspiration next to
 * the editor. It is not what anyone here said: "Use as starting draft" only
 * fills the fields — the curator rewrites them with what they heard, and
 * saving refuses a field left word for word as the sample.
 */
const SampleDraft = ({ sample, onUse }: { sample: unknown; onUse: (d: SampleStoryText) => void }) => {
  const [lang, setLang] = useState<'th' | 'en'>('th');
  const d = cleanSample(sample, lang) ?? cleanSample(sample, lang === 'th' ? 'en' : 'th');
  if (!d) return null;
  const rows: Array<[string, string | undefined]> = [['Voice', d.hostRole], ['Best moment', d.bestMoment], ['Order / do', d.orderThis], ['Tip', d.insiderTip]];
  return (
    <div className="rounded-lg border border-dashed border-amber-400/60 bg-muted/30 p-3 space-y-2" data-sample-story="">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-wide text-amber-600 dark:text-amber-300">Sample story · not from this place yet</p>
        <div className="flex gap-1" role="group" aria-label="Sample language">
          {(['th', 'en'] as const).map((l) => (
            <button key={l} type="button" onClick={() => setLang(l)} aria-pressed={lang === l}
              className={`h-6 px-2 rounded-full text-[10px] font-semibold border hairline ${lang === l ? 'bg-secondary text-foreground' : 'text-muted-foreground'}`}>{l.toUpperCase()}</button>
          ))}
        </div>
      </div>
      <p className="text-[11px] text-muted-foreground">Written by a model from the facts only, to show what a finished place looks like. Inspiration — not what anyone here said. Real stories always replace it.</p>
      <p className="text-sm italic text-muted-foreground leading-relaxed">{d.story}</p>
      {rows.filter(([, v]) => !!v).map(([k, v]) => (
        <p key={k} className="text-[12px] text-muted-foreground"><span className="font-semibold text-foreground/70">{k}: </span>{v}</p>
      ))}
      <Button type="button" size="sm" variant="outline" onClick={() => onUse(d)}>Use as starting draft</Button>
    </div>
  );
};

export default AdminFirst300;
