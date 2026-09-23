import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CheckCircle2, XCircle, Loader2, BookOpen } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';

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

const TABS: Array<{ id: Submission['status']; label: string }> = [
  { id: 'pending', label: 'To review' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
];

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
      const { data, error } = await (supabase as any).from('story_feedback')
        .select('poi_key,poi_id,matched,note,why_text,story_text,updated_at')
        .order('updated_at', { ascending: false }).limit(1000);
      if (error) { setGroups([]); return; }
      const rows = (data || []) as Report[];
      const ids = [...new Set(rows.map((r) => r.poi_id).filter(Boolean))] as string[];
      const names = new Map<string, string>();
      if (ids.length) {
        const { data: pois } = await supabase.from('pois').select('id,name').in('id', ids);
        (pois || []).forEach((p: any) => names.set(p.id, p.name));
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

const AdminStories = () => {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Submission['status']>('pending');
  const [rows, setRows] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [missingTable, setMissingTable] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = async () => {
    setLoading(true);
    const { data, error } = await (supabase as any)
      .from('poi_story_submissions')
      .select('*')
      .eq('status', tab)
      .order('created_at', { ascending: tab === 'pending' })
      .limit(200);
    if (error) {
      if (/does not exist|could not find/i.test(error.message)) setMissingTable(true);
      else toast.error(error.message);
      setLoading(false);
      return;
    }
    const subs = (data || []) as Submission[];
    const ids = Array.from(new Set(subs.map((s) => s.poi_id)));
    if (ids.length) {
      const { data: pois } = await supabase.from('pois').select('*').in('id', ids);
      const map = new Map((pois || []).map((p: any) => [p.id, p]));
      subs.forEach((s) => {
        const p: any = map.get(s.poi_id);
        if (p) s.poi = { name: p.name, city: p.city, story: p.story ?? null };
      });
    }
    setRows(subs);
    setLoading(false);
  };

  useEffect(() => { load(); }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  const decide = async (s: Submission, approve: boolean) => {
    if (!approve && !(notes[s.id] || '').trim()) {
      toast.error('Say why — the venue sees this note');
      return;
    }
    setBusyId(s.id);
    const edited = edits[s.id];
    const { error } = await (supabase.rpc as any)('review_poi_story', {
      p_submission_id: s.id,
      p_approve: approve,
      p_note: (notes[s.id] || '').trim() || null,
      p_story: approve && edited !== undefined && edited.trim() !== s.story.trim() ? edited.trim() : null,
    });
    setBusyId(null);
    if (error) { toast.error(error.message); return; }
    toast.success(approve ? 'Approved — it is on the place now' : 'Returned to the venue');
    load();
  };

  return (
    <div className="w-full">
      <div className="max-w-5xl mx-auto">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mb-6">
          <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent mb-1">Curation</p>
          <h1 className="font-display font-bold text-3xl text-foreground">Stories</h1>
          <p className="text-sm text-muted-foreground mt-1">
            What venues tell Routte about themselves. Keep it true and specific; cut anything that sells.
          </p>
        </motion.div>

        <TravellerReports />

        {missingTable ? (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
            Apply <code>supabase/migrations/20260923120000_experience_network.sql</code> to start receiving venue stories.
          </div>
        ) : (
          <>
            <div className="flex gap-1 mb-4 border-b hairline">
              {TABS.map((t) => (
                <button key={t.id} onClick={() => setTab(t.id)}
                  className={`relative px-4 py-2 text-xs font-mono-data uppercase tracking-[0.18em] ${tab === t.id ? 'text-accent' : 'text-muted-foreground hover:text-foreground'}`}>
                  {t.label}
                  {tab === t.id && <motion.span layoutId="stories-tab" className="absolute inset-x-0 -bottom-px h-0.5 bg-accent" />}
                </button>
              ))}
            </div>

            {loading ? (
              <div className="text-center py-12 text-muted-foreground"><Loader2 className="w-5 h-5 animate-spin inline mr-2" /> Loading…</div>
            ) : rows.length === 0 ? (
              <div className="text-center py-16 text-muted-foreground">
                <BookOpen className="w-10 h-10 mx-auto mb-3 opacity-50" />
                <p className="text-sm">Nothing {tab === 'pending' ? 'to review' : tab}.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {rows.map((s) => {
                  const text = edits[s.id] ?? s.story;
                  const selling = MARKETING.test(text);
                  return (
                    <div key={s.id} className="surface-1 border hairline rounded-xl p-5">
                      <div className="flex items-start justify-between gap-4 mb-3">
                        <div className="min-w-0">
                          <button onClick={() => navigate(`/admin/poi/${s.poi_id}`)} className="font-display font-bold text-lg text-foreground hover:text-accent truncate">
                            {s.poi?.name || s.poi_id}
                          </button>
                          <p className="text-xs text-muted-foreground">{s.poi?.city}{s.poi?.story ? ' · replaces the current story' : ' · first story'}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {selling && <Badge variant="destructive" className="text-[9px] uppercase">Sounds like an ad</Badge>}
                          <span className="text-[10px] font-mono-data text-muted-foreground">{new Date(s.created_at).toLocaleString()}</span>
                        </div>
                      </div>

                      {s.status === 'pending' ? (
                        <Textarea value={text} onChange={(e) => setEdits({ ...edits, [s.id]: e.target.value })} rows={4} maxLength={1200} className="text-sm" />
                      ) : (
                        <p className="text-sm text-foreground/90 leading-relaxed">{s.story}</p>
                      )}

                      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        {s.host_name && <span>Host: <span className="text-foreground">{s.host_name}{s.host_role ? `, ${s.host_role}` : ''}</span></span>}
                        {s.since_year && <span>Since: <span className="text-foreground">{s.since_year}</span></span>}
                        {s.moods?.length > 0 && <span>Moods: <span className="text-foreground">{s.moods.join(', ')}</span></span>}
                        {s.best_time?.length > 0 && <span>Best: <span className="text-foreground">{s.best_time.join(', ')}</span></span>}
                        {s.best_moment && <span>Moment: <span className="text-foreground">{s.best_moment}</span></span>}
                        {!!s.good_for?.length && <span>Good for: <span className="text-foreground">{s.good_for.join(', ')}</span></span>}
                        {s.order_this && <span>Order: <span className="text-foreground">{s.order_this}</span></span>}
                        {s.insider_tip && <span>Tip: <span className="text-foreground">{s.insider_tip}</span></span>}
                        {s.avoid_when && <span>Avoid: <span className="text-foreground">{s.avoid_when}</span></span>}
                      </div>
                      {s.poi?.story && s.status === 'pending' && (
                        <p className="mt-3 text-xs text-muted-foreground border-l-2 hairline pl-3">Current: {s.poi.story}</p>
                      )}
                      {s.review_note && <p className="mt-2 text-xs text-muted-foreground">Note: {s.review_note}</p>}

                      {s.status === 'pending' && (
                        <div className="mt-4 flex flex-col md:flex-row gap-2">
                          <Input value={notes[s.id] || ''} onChange={(e) => setNotes({ ...notes, [s.id]: e.target.value })}
                            placeholder="Note to the venue (required to return)" className="flex-1 h-9 text-sm" />
                          <div className="flex gap-2">
                            <Button variant="outline" size="sm" disabled={busyId === s.id} onClick={() => decide(s, false)} className="gap-1.5">
                              <XCircle className="w-4 h-4" /> Return
                            </Button>
                            <Button size="sm" disabled={busyId === s.id} onClick={() => decide(s, true)} className="gap-1.5">
                              {busyId === s.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                              {edits[s.id] !== undefined && edits[s.id].trim() !== s.story.trim() ? 'Approve with edits' : 'Approve'}
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default AdminStories;
