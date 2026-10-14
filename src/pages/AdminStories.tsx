import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CheckCircle2, Loader2, BookOpen, Pencil, Undo2, Lock, RotateCw } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { fetchAll } from '@/lib/fetchAll';
import { chunk } from '@/admin/util';

/**
 * Look up POIs by id in chunks — a long .in() list goes in the URL and fails
 * past a few hundred ids. Returns the rows, or an error message.
 */
async function poisByIds<T = any>(ids: string[], cols: string): Promise<{ rows: T[]; error: string | null }> {
  const rows: T[] = [];
  for (const part of chunk(ids, 100)) {
    const { data, error } = await supabase.from('pois').select(cols).in('id', part);
    if (error) return { rows, error: error.message };
    rows.push(...((data || []) as T[]));
  }
  return { rows, error: null };
}

interface Submission {
  id: string;
  poi_id: string;
  story: string;
  host_name: string | null;
  host_role: string | null;
  since_year: number | null;
  moods: string[];
  best_time: string[];
  best_moment?: string | null;
  good_for?: string[];
  order_this?: string | null;
  insider_tip?: string | null;
  avoid_when?: string | null;
  status: 'pending' | 'approved' | 'rejected';
  review_note: string | null;
  created_at: string;
  poi?: { name: string; city: string | null; story: string | null };
}

// Words that mean a venue is advertising rather than telling. A hit is a
// prompt to edit, not an automatic rejection.
const MARKETING = /\b(best|must[- ]?(try|see|visit)|amazing|hidden gem|number one|no\.? ?1|world[- ]class|unbeatable)\b|ที่สุด|ห้ามพลาด|อันดับหนึ่ง|เบอร์หนึ่ง|!{1,}/i;

/**
 * Story review — the gate between what a venue says about itself and what a
 * traveller is told. Approving copies the (optionally edited) story onto the
 * POI; the route engine reads it from there.
 */
interface Report { poi_key: string; poi_id: string | null; matched: boolean; note: string | null; why_text: string | null; story_text: string | null; updated_at: string }

/**
 * What travellers said when asked "did this match what you found?" — the
 * other half of review. A place with "not quite" answers is where a story
 * (or the engine's reason) needs a curator's eye first.
 */
const TravellerReports = () => {
  const navigate = useNavigate();
  const [groups, setGroups] = useState<Array<{ key: string; poiId: string | null; name: string; yes: number; no: Report[] }> | null>(null);

  useEffect(() => {
    (async () => {
      // Every answer, paged — a .limit(1000) dropped the oldest reports and
      // undercounted the "no"s per place.
      const { data, error } = await fetchAll<Report>(() => (supabase as any).from('story_feedback')
        .select('poi_key,poi_id,matched,note,why_text,story_text,updated_at')
        .order('updated_at', { ascending: false }).order('id'));
      if (error) { toast.error(`Traveller reports: ${error.message}`); setGroups([]); return; }
      const rows = data;
      const ids = [...new Set(rows.map((r) => r.poi_id).filter(Boolean))] as string[];
      const names = new Map<string, string>();
      if (ids.length) {
        const { rows: pois, error: pErr } = await poisByIds(ids, 'id,name');
        if (pErr) toast.error(pErr);
        pois.forEach((p: any) => names.set(p.id, p.name));
      }
      const by = new Map<string, { key: string; poiId: string | null; name: string; yes: number; no: Report[] }>();
      for (const r of rows) {
        const g = by.get(r.poi_key) || { key: r.poi_key, poiId: r.poi_id, name: (r.poi_id && names.get(r.poi_id)) || r.poi_key, yes: 0, no: [] };
        if (r.matched) g.yes++; else g.no.push(r);
        by.set(r.poi_key, g);
      }
      setGroups([...by.values()].filter((g) => g.no.length > 0).sort((a, b) => b.no.length - a.no.length));
    })();
  }, []);

  if (!groups || groups.length === 0) return null;
  return (
    <section className="mb-8">
      <h2 className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-destructive mb-2">Travellers said “not quite” · {groups.length} places</h2>
      <div className="space-y-2">
        {groups.map((g) => (
          <div key={g.key} className="surface-1 border hairline rounded-xl p-4">
            <div className="flex items-center justify-between gap-3">
              <button disabled={!g.poiId} onClick={() => g.poiId && navigate(`/admin/poi/${g.poiId}`)} className="font-display font-bold text-foreground hover:text-accent truncate text-left">{g.name}</button>
              <span className="text-xs font-mono-data shrink-0"><span className="text-destructive">{g.no.length} no</span> · <span className="text-muted-foreground">{g.yes} yes</span></span>
            </div>
            <ul className="mt-2 space-y-1.5">
              {g.no.slice(0, 5).map((r, i) => (
                <li key={i} className="text-xs text-muted-foreground">
                  {r.note ? <span className="text-foreground">“{r.note}”</span> : <span className="italic">no note</span>}
                  {r.story_text ? <span> — on the story</span> : r.why_text ? <span> — on “{r.why_text.slice(0, 90)}”</span> : null}
                </li>
              ))}
            </ul>
            {!g.poiId && <p className="mt-2 text-[11px] text-muted-foreground">A Google place, not in the catalog yet — worth adding to the First 300 with a real story, or leaving out.</p>}
          </div>
        ))}
      </div>
    </section>
  );
};

type Tab = 'tocheck' | 'checked' | 'down' | 'writeups';

const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'tocheck', label: 'Published · to check' },
  { id: 'checked', label: 'Checked' },
  { id: 'down', label: 'Taken down' },
  { id: 'writeups', label: 'Place text' },
];

interface LivePlace { name: string; city: string | null; story: string | null; host_name: string | null; host_role: string | null; order_this: string | null; insider_tip: string | null; best_moment: string | null; avoid_when: string | null }

/**
 * A venue's story goes live the moment the venue saves it (see the
 * stories_publish_and_writeups migration). This page is the check after the
 * fact: read what went live, tidy the wording on the place itself, mark it
 * checked — or take it down, which restores what the place said before.
 */
const SUBS_PAGE = 200;
const WRITEUPS_PAGE = 200;

/** "Showing N of M" with a way to load the next page. */
const MoreRow = ({ shown, total, onMore }: { shown: number; total: number | null; onMore: () => void }) =>
  total !== null && total > shown ? (
    <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground pt-1">
      <span>Showing {shown} of {total}</span>
      <Button variant="outline" size="sm" onClick={onMore}>Load more</Button>
    </div>
  ) : null;

const StoriesTab = ({ tab }: { tab: Exclude<Tab, 'writeups'> }) => {
  const navigate = useNavigate();
  const [rows, setRows] = useState<Array<Submission & { checked_at?: string | null; live?: LivePlace }>>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [limit, setLimit] = useState(SUBS_PAGE);
  const [total, setTotal] = useState<number | null>(null);

  const load = async () => {
    setLoading(true);
    let q = (supabase as any).from('poi_story_submissions').select('*', { count: 'exact' });
    if (tab === 'down') q = q.eq('status', 'rejected').neq('review_note', 'superseded');
    else q = q.eq('status', 'approved')[tab === 'tocheck' ? 'is' : 'not']('checked_at', null);
    const { data, error, count } = await q.order('created_at', { ascending: tab === 'tocheck' }).order('id').limit(limit);
    if (error) { toast.error(error.message); setLoading(false); return; }
    setTotal(count ?? null);
    const subs = (data || []) as Array<Submission & { checked_at?: string | null; live?: LivePlace }>;
    const ids = Array.from(new Set(subs.map((s) => s.poi_id)));
    if (ids.length) {
      const { rows: pois, error: pErr } = await poisByIds(ids, 'id,name,city,story,host_name,host_role,order_this,insider_tip,best_moment,avoid_when');
      if (pErr) toast.error(pErr);
      const map = new Map(pois.map((p: any) => [p.id, p]));
      subs.forEach((s) => {
        const p: any = map.get(s.poi_id);
        if (p) { s.live = p; s.poi = { name: p.name, city: p.city, story: p.story }; }
      });
    }
    setRows(subs);
    setLoading(false);
  };
  useEffect(() => { load(); }, [tab, limit]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setLimit(SUBS_PAGE); }, [tab]);

  const saveLive = async (s: Submission & { live?: LivePlace }) => {
    const text = (edits[s.id] ?? '').trim();
    if (text.length < 40) { toast.error('Keep at least two sentences'); return; }
    setBusyId(s.id);
    const { error } = await (supabase as any).from('pois')
      .update({ story: text, story_updated_at: new Date().toISOString() }).eq('id', s.poi_id);
    if (!error) await (supabase.rpc as any)('check_poi_story', { p_submission_id: s.id });
    setBusyId(null);
    if (error) { toast.error(error.message); return; }
    toast.success('Saved on the place — Routte writes its place text again from this');
    setEdits((e) => { const n = { ...e }; delete n[s.id]; return n; });
    load();
  };

  const markChecked = async (s: Submission) => {
    setBusyId(s.id);
    const { error } = await (supabase.rpc as any)('check_poi_story', { p_submission_id: s.id });
    setBusyId(null);
    if (error) { toast.error(error.message); return; }
    toast.success('Checked');
    load();
  };

  const takeDown = async (s: Submission) => {
    const note = (notes[s.id] || '').trim();
    if (!note) { toast.error('Say why — the venue sees this note'); return; }
    setBusyId(s.id);
    const { error } = await (supabase.rpc as any)('revert_poi_story', { p_submission_id: s.id, p_note: note });
    setBusyId(null);
    if (error) {
      toast.error(/newer_story_exists/.test(error.message) ? 'A newer story is live for this place — take that one down instead' : error.message);
      return;
    }
    toast.success('Taken down — the place shows what it said before');
    load();
  };

  if (loading) return <div className="text-center py-12 text-muted-foreground"><Loader2 className="w-5 h-5 animate-spin inline mr-2" /> Loading…</div>;
  if (rows.length === 0) return (
    <div className="text-center py-16 text-muted-foreground">
      <BookOpen className="w-10 h-10 mx-auto mb-3 opacity-50" />
      <p className="text-sm">{tab === 'tocheck' ? 'Nothing new since the last check.' : 'Nothing here.'}</p>
    </div>
  );

  return (
    <div className="space-y-3">
      {rows.map((s) => {
        const live = s.live?.story ?? '';
        const editing = edits[s.id] !== undefined;
        const text = editing ? edits[s.id] : live;
        const selling = MARKETING.test(tab === 'down' ? s.story : text);
        return (
          <div key={s.id} className="surface-1 border hairline rounded-xl p-5">
            <div className="flex items-start justify-between gap-4 mb-3">
              <div className="min-w-0">
                <button onClick={() => navigate(`/admin/poi/${s.poi_id}`)} className="font-display font-bold text-lg text-foreground hover:text-accent truncate">
                  {s.poi?.name || s.poi_id}
                </button>
                <p className="text-xs text-muted-foreground">
                  {s.poi?.city}
                  {tab !== 'down' && live.trim() !== s.story.trim() ? ' · live text has been edited since' : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {selling && <Badge variant="destructive" className="text-[9px] uppercase">Sounds like an ad</Badge>}
                <span className="text-[10px] font-mono-data text-muted-foreground">{new Date(s.created_at).toLocaleString()}</span>
              </div>
            </div>

            {tab === 'down' ? (
              <p className="text-sm text-foreground/80 leading-relaxed line-through decoration-muted-foreground/40">{s.story}</p>
            ) : editing ? (
              <Textarea value={text} onChange={(e) => setEdits({ ...edits, [s.id]: e.target.value })} rows={5} maxLength={1200} className="text-sm" />
            ) : (
              <p className="text-sm text-foreground/90 leading-relaxed">{live || s.story}</p>
            )}

            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              {s.host_name && <span>Host: <span className="text-foreground">{s.host_name}{s.host_role ? `, ${s.host_role}` : ''}</span></span>}
              {s.since_year && <span>Since: <span className="text-foreground">{s.since_year}</span></span>}
              {s.best_moment && <span>Moment: <span className="text-foreground">{s.best_moment}</span></span>}
              {s.order_this && <span>Order: <span className="text-foreground">{s.order_this}</span></span>}
              {s.insider_tip && <span>Tip: <span className="text-foreground">{s.insider_tip}</span></span>}
              {s.avoid_when && <span>Avoid: <span className="text-foreground">{s.avoid_when}</span></span>}
            </div>
            {s.review_note && tab === 'down' && <p className="mt-2 text-xs text-muted-foreground">Note to venue: {s.review_note}</p>}

            {tab !== 'down' && (
              <div className="mt-4 flex flex-col md:flex-row gap-2">
                {editing ? (
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => setEdits((e) => { const n = { ...e }; delete n[s.id]; return n; })}>Cancel</Button>
                    <Button size="sm" disabled={busyId === s.id} onClick={() => saveLive(s)} className="gap-1.5">
                      {busyId === s.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Pencil className="w-4 h-4" />} Save on the place
                    </Button>
                  </div>
                ) : (
                  <>
                    <Input value={notes[s.id] || ''} onChange={(e) => setNotes({ ...notes, [s.id]: e.target.value })}
                      placeholder="Why it's coming down (the venue sees this)" className="flex-1 h-9 text-sm" />
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" disabled={busyId === s.id} onClick={() => takeDown(s)} className="gap-1.5">
                        <Undo2 className="w-4 h-4" /> Take down
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => setEdits({ ...edits, [s.id]: live || s.story })} className="gap-1.5">
                        <Pencil className="w-4 h-4" /> Edit
                      </Button>
                      {tab === 'tocheck' && (
                        <Button size="sm" disabled={busyId === s.id} onClick={() => markChecked(s)} className="gap-1.5">
                          {busyId === s.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />} Looks right
                        </Button>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        );
      })}
      <MoreRow shown={rows.length} total={total} onMore={() => setLimit((n) => n + SUBS_PAGE)} />
    </div>
  );
};

interface Writeup {
  poi_id: string; lang: 'th' | 'en'; description: string | null; highlights: string[]; activity: string | null;
  source: 'engine' | 'admin'; locked: boolean; updated_at: string; name?: string; city?: string | null;
}

/**
 * The place text the route engine wrote — description, highlights, activity —
 * kept per place and language and reused on every Routte. Edit it here: an
 * edited row is locked and Routte never rewrites it. "Let Routte rewrite"
 * deletes the row; the next Routte through the place writes a fresh one.
 */
const WriteupsTab = () => {
  const navigate = useNavigate();
  const [lang, setLang] = useState<'th' | 'en'>('th');
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<Writeup[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<Record<string, { description: string; highlights: string; activity: string }>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [term, setTerm] = useState('');
  const [limit, setLimit] = useState(WRITEUPS_PAGE);
  const [total, setTotal] = useState<number | null>(null);
  const [lockedTotal, setLockedTotal] = useState<number | null>(null);

  // Search runs in the database (debounced), not over the first page only.
  useEffect(() => {
    const t = setTimeout(() => { setTerm(q.trim()); setLimit(WRITEUPS_PAGE); }, 350);
    return () => clearTimeout(t);
  }, [q]);

  const cols = 'poi_id,lang,description,highlights,activity,source,locked,updated_at';
  const load = async () => {
    setLoading(true);
    let list: Writeup[] = [];
    if (term) {
      // Find matching places by name first, then their write-ups in this language.
      const like = `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
      const { data: pois, error } = await supabase.from('pois').select('id,name,city')
        .or(`name.ilike.${JSON.stringify(like)},name_th.ilike.${JSON.stringify(like)}`).limit(1000);
      if (error) { toast.error(error.message); setLoading(false); return; }
      const map = new Map((pois || []).map((p: any) => [p.id, p]));
      for (const part of chunk([...map.keys()], 100)) {
        const { data, error: wErr } = await (supabase as any).from('poi_writeups').select(cols).eq('lang', lang).in('poi_id', part);
        if (wErr) { toast.error(wErr.message); break; }
        list.push(...((data || []) as Writeup[]));
      }
      list.forEach((w) => { const p: any = map.get(w.poi_id); if (p) { w.name = p.name; w.city = p.city; } });
      list.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
      setTotal(list.length);
    } else {
      const [{ data, error, count }, { count: locked }] = await Promise.all([
        (supabase as any).from('poi_writeups').select(cols, { count: 'exact' })
          .eq('lang', lang).order('updated_at', { ascending: false }).order('poi_id').limit(limit),
        (supabase as any).from('poi_writeups').select('poi_id', { count: 'exact', head: true }).eq('lang', lang).eq('locked', true),
      ]);
      if (error) { toast.error(error.message); setLoading(false); return; }
      list = (data || []) as Writeup[];
      setTotal(count ?? null);
      setLockedTotal(locked ?? null);
      const ids = list.map((w) => w.poi_id);
      if (ids.length) {
        const { rows: pois, error: pErr } = await poisByIds(ids, 'id,name,city');
        if (pErr) toast.error(pErr);
        const map = new Map(pois.map((p: any) => [p.id, p]));
        list.forEach((w) => { const p: any = map.get(w.poi_id); if (p) { w.name = p.name; w.city = p.city; } });
      }
    }
    setRows(list);
    setLoading(false);
  };
  useEffect(() => { load(); }, [lang, term, limit]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (w: Writeup) => {
    const d = draft[w.poi_id];
    if (!d) return;
    setBusy(w.poi_id);
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await (supabase as any).from('poi_writeups').update({
      description: d.description.trim() || null,
      highlights: d.highlights.split(/[,،\n]/).map((x) => x.trim()).filter(Boolean).slice(0, 4),
      activity: d.activity.trim() || null,
      source: 'admin', locked: true, updated_by: user?.id ?? null, updated_at: new Date().toISOString(),
    }).eq('poi_id', w.poi_id).eq('lang', w.lang);
    setBusy(null);
    if (error) { toast.error(error.message); return; }
    toast.success('Saved and locked — Routte uses these words from the next Routte (up to 12h for cached days)');
    setDraft((x) => { const n = { ...x }; delete n[w.poi_id]; return n; });
    load();
  };

  const rewrite = async (w: Writeup) => {
    // Deleting is the whole action — a locked row is someone's hand edit, and
    // there's no undo once it's gone.
    const edited = w.locked ? ' Your edited words will be lost.' : '';
    if (!window.confirm(`Delete the ${w.lang.toUpperCase()} write-up for ${w.name || 'this place'} and let Routte write a new one?${edited}`)) return;
    setBusy(w.poi_id);
    const { error } = await (supabase as any).from('poi_writeups').delete().eq('poi_id', w.poi_id).eq('lang', w.lang);
    setBusy(null);
    if (error) { toast.error(error.message); return; }
    toast.success('Cleared — the next Routte through this place writes it again');
    load();
  };

  const shown = rows;

  return (
    <div>
      <div className="flex flex-col md:flex-row gap-2 mb-4">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a place" className="h-9 text-sm md:max-w-xs" />
        <div className="flex gap-1">
          {(['th', 'en'] as const).map((l) => (
            <Button key={l} size="sm" variant={lang === l ? 'default' : 'outline'} onClick={() => setLang(l)}>{l === 'th' ? 'ไทย' : 'English'}</Button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground md:ml-auto self-center">
          {term ? `${rows.length} matching` : `${total ?? rows.length} places`}
          {!term && lockedTotal !== null ? ` · ${lockedTotal} locked` : ''}
        </p>
      </div>
      {loading ? (
        <div className="text-center py-12 text-muted-foreground"><Loader2 className="w-5 h-5 animate-spin inline mr-2" /> Loading…</div>
      ) : shown.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <BookOpen className="w-10 h-10 mx-auto mb-3 opacity-50" />
          <p className="text-sm">{term ? `No place text for a place matching “${term}”.` : 'No place text yet — it is saved the first time a Routte goes through a place that has a local story.'}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {shown.map((w) => {
            const d = draft[w.poi_id];
            return (
              <div key={w.poi_id} className="surface-1 border hairline rounded-xl p-5">
                <div className="flex items-start justify-between gap-3 mb-2">
                  <button onClick={() => navigate(`/admin/poi/${w.poi_id}`)} className="font-display font-bold text-foreground hover:text-accent truncate text-left">{w.name || w.poi_id}</button>
                  <div className="flex items-center gap-2 shrink-0">
                    {w.locked ? <Badge className="text-[9px] uppercase gap-1"><Lock className="w-3 h-3" /> Edited · locked</Badge>
                      : <Badge variant="outline" className="text-[9px] uppercase">Written by Routte</Badge>}
                    <span className="text-[10px] font-mono-data text-muted-foreground">{new Date(w.updated_at).toLocaleDateString()}</span>
                  </div>
                </div>
                {d ? (
                  <div className="space-y-2">
                    <label className="block text-[11px] text-muted-foreground">Description (one sentence)
                      <Textarea rows={2} maxLength={300} value={d.description} onChange={(e) => setDraft({ ...draft, [w.poi_id]: { ...d, description: e.target.value } })} className="text-sm mt-1" />
                    </label>
                    <label className="block text-[11px] text-muted-foreground">Highlights (comma-separated, up to 4)
                      <Input value={d.highlights} onChange={(e) => setDraft({ ...draft, [w.poi_id]: { ...d, highlights: e.target.value } })} className="text-sm mt-1 h-9" />
                    </label>
                    <label className="block text-[11px] text-muted-foreground">Activity (what to do there)
                      <Input maxLength={120} value={d.activity} onChange={(e) => setDraft({ ...draft, [w.poi_id]: { ...d, activity: e.target.value } })} className="text-sm mt-1 h-9" />
                    </label>
                    <div className="flex gap-2 pt-1">
                      <Button variant="outline" size="sm" onClick={() => setDraft((x) => { const n = { ...x }; delete n[w.poi_id]; return n; })}>Cancel</Button>
                      <Button size="sm" disabled={busy === w.poi_id} onClick={() => save(w)} className="gap-1.5">
                        {busy === w.poi_id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />} Save and lock
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="text-sm text-foreground/90">{w.description || <span className="italic text-muted-foreground">no description</span>}</p>
                    {w.highlights?.length > 0 && <p className="mt-1 text-xs text-muted-foreground">{w.highlights.join(' · ')}</p>}
                    {w.activity && <p className="mt-1 text-xs text-muted-foreground">Do: <span className="text-foreground">{w.activity}</span></p>}
                    <div className="mt-3 flex gap-2">
                      <Button variant="outline" size="sm" className="gap-1.5"
                        onClick={() => setDraft({ ...draft, [w.poi_id]: { description: w.description || '', highlights: (w.highlights || []).join(', '), activity: w.activity || '' } })}>
                        <Pencil className="w-4 h-4" /> Edit
                      </Button>
                      <Button variant="ghost" size="sm" disabled={busy === w.poi_id} onClick={() => rewrite(w)} className="gap-1.5 text-muted-foreground">
                        <RotateCw className="w-4 h-4" /> Let Routte rewrite
                      </Button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
          {!term && <MoreRow shown={rows.length} total={total} onMore={() => setLimit((n) => n + WRITEUPS_PAGE)} />}
        </div>
      )}
    </div>
  );
};

const AdminStories = () => {
  const [tab, setTab] = useState<Tab>('tocheck');
  return (
    <div className="w-full">
      <div className="max-w-5xl mx-auto">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mb-6">
          <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent mb-1">Curation</p>
          <h1 className="font-display font-bold text-3xl text-foreground">Stories</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Venue stories go live when the venue saves them. Check what went up, tidy the words, or take it down.
            Place text is what Routte wrote about a place from its story — kept and reused, yours to edit.
          </p>
        </motion.div>

        <TravellerReports />

        <div className="flex gap-1 mb-4 border-b hairline overflow-x-auto">
          {TABS.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`relative px-4 py-2 text-xs font-mono-data uppercase tracking-[0.18em] whitespace-nowrap ${tab === t.id ? 'text-accent' : 'text-muted-foreground hover:text-foreground'}`}>
              {t.label}
              {tab === t.id && <motion.span layoutId="stories-tab" className="absolute inset-x-0 -bottom-px h-0.5 bg-accent" />}
            </button>
          ))}
        </div>

        {tab === 'writeups' ? <WriteupsTab /> : <StoriesTab tab={tab} />}
      </div>
    </div>
  );
};

export default AdminStories;
