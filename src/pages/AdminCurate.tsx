import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, Loader2, MapPin, Navigation, CheckCircle2, XCircle, Save, Crosshair, ExternalLink } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { isHttpUrl } from '@/admin/util';
import { EXPERIENCE_MOODS, BEST_TIMES, SUGGESTED_FOR, GOOD_FOR, NOISE, layerCount, LAYER_COUNT } from '@/lib/experience';

const ZONES = ['Nimman', 'Old City', 'Santitham', 'Riverside', 'Night Bazaar', 'Wua Lai', 'Suthep'] as const;

interface Poi {
  id: string; name: string; name_th: string | null; category: string; district: string | null;
  lat: number; lng: number; website: string | null; phone: string | null; photo_url: string | null;
  opening_hours: string | null; source: string | null; source_data: Record<string, string> | null;
  curation_status: string | null; is_active: boolean;
  story: string | null; host_name: string | null; host_role: string | null; since_year: number | null;
  best_time: string[]; best_moment: string | null; good_for: string[]; suggested_for: string[];
  order_this: string | null; insider_tip: string | null; avoid_when: string | null;
  moods: string[]; noise: string | null; price_per_person: number | null; pairs_with: string[];
}

const distance = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const R = 6371000, r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

const Chips = ({ options, value, max, onChange }: { options: readonly string[]; value: string[]; max: number; onChange: (v: string[]) => void }) => (
  <div className="flex flex-wrap gap-1.5">
    {options.map((o) => {
      const on = value.includes(o);
      return (
        <button key={o} type="button" onClick={() => onChange(on ? value.filter((x) => x !== o) : value.length >= max ? value : [...value, o])}
          className={`px-3 h-9 rounded-full text-[13px] border ${on ? 'bg-accent text-accent-foreground border-transparent' : 'hairline text-muted-foreground'}`}>
          {o}
        </button>
      );
    })}
  </div>
);

const Q = ({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) => (
  <section className="space-y-2">
    <p className="text-sm font-display font-bold"><span className="text-accent font-mono-data mr-1.5">{String(n).padStart(2, '0')}</span>{title}</p>
    {hint && <p className="text-[12px] text-muted-foreground -mt-1">{hint}</p>}
    {children}
  </section>
);

/**
 * Field kit — the First 300 are made here, by someone standing in the place.
 * Pick a zone (or "near me"), open a candidate, ask ten questions, and mark it
 * ready. Built for a phone in one hand: the admin works on the web, so this is
 * admin.routte.to on a curator's phone.
 */
const AdminCurate = () => {
  const [zone, setZone] = useState<string>('Nimman');
  const [rows, setRows] = useState<Poi[]>([]);
  const [loading, setLoading] = useState(true);
  const [here, setHere] = useState<{ lat: number; lng: number } | null>(null);
  const [open, setOpen] = useState<Poi | null>(null);
  const [f, setF] = useState<Poi | null>(null);
  const [busy, setBusy] = useState(false);
  const [counts, setCounts] = useState<{ ready: number; candidate: number }>({ ready: 0, candidate: 0 });
  const [matched, setMatched] = useState<number | null>(null);

  const load = async () => {
    setLoading(true);
    const base = () => {
      let q = (supabase as any).from('pois').select('*', { count: 'exact' }).ilike('city', 'Chiang Mai%').eq('curation_status', 'candidate');
      if (zone !== 'all') q = q.eq('district', zone);
      return q;
    };
    let data: Poi[] | null = null;
    let error: { message: string } | null = null;
    let count: number | null = null;
    if (here) {
      // "Near me": filter to a box around the curator in the database, widening
      // until there is enough to work with — a plain .limit(500) over the whole
      // city returned an arbitrary 500, often none of them nearby.
      for (const km of [1.5, 4, 10, 30]) {
        const dLat = km / 111;
        const dLng = km / (111 * Math.max(0.1, Math.cos((here.lat * Math.PI) / 180)));
        ({ data, error, count } = await base()
          .gte('lat', here.lat - dLat).lte('lat', here.lat + dLat)
          .gte('lng', here.lng - dLng).lte('lng', here.lng + dLng)
          .limit(500));
        if (error || (count ?? 0) >= 40) break;
      }
    } else {
      ({ data, error, count } = await base().order('category').order('id').limit(500));
    }
    if (error) toast.error(error.message);
    setRows((data || []) as Poi[]);
    setMatched(error ? null : count);
    const [{ count: ready }, { count: candidate }] = await Promise.all([
      (supabase as any).from('pois').select('id', { count: 'exact', head: true }).ilike('city', 'Chiang Mai%').eq('curation_status', 'ready'),
      (supabase as any).from('pois').select('id', { count: 'exact', head: true }).ilike('city', 'Chiang Mai%').eq('curation_status', 'candidate'),
    ]);
    setCounts({ ready: ready || 0, candidate: candidate || 0 });
    setLoading(false);
  };
  useEffect(() => { load(); }, [zone, here]); // eslint-disable-line react-hooks/exhaustive-deps

  const nearMe = () => {
    navigator.geolocation?.getCurrentPosition(
      (p) => { setHere({ lat: p.coords.latitude, lng: p.coords.longitude }); setZone('all'); },
      () => toast.error('Location unavailable'),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const list = useMemo(() => {
    const withD = rows.map((r) => ({ r, d: here ? distance(here, r) : null }));
    return withD.sort((a, b) => (a.d != null && b.d != null ? a.d - b.d : a.r.category.localeCompare(b.r.category))).slice(0, 120);
  }, [rows, here]);

  const start = (p: Poi) => {
    setOpen(p);
    // Hours from OSM are a lead, not a fact — prefilled for the curator to confirm on site.
    setF({ ...p, opening_hours: p.opening_hours || p.source_data?.opening_hours || '' , best_time: p.best_time || [], good_for: p.good_for || [], suggested_for: p.suggested_for || [], moods: p.moods || [] });
    window.scrollTo({ top: 0 });
  };

  const save = async (status: 'candidate' | 'ready' | 'passed') => {
    if (!f) return;
    if (status === 'ready') {
      const missing = [!f.story?.trim() && 'the story', !(f.best_time.length || f.best_moment?.trim()) && 'when to come', !f.opening_hours?.trim() && 'opening hours'].filter(Boolean);
      if (missing.length) { toast.error(`Before it goes live, add ${missing.join(', ')}.`); return; }
    }
    setBusy(true);
    const { data: { user } } = await supabase.auth.getUser();
    const payload: Record<string, unknown> = {
      story: f.story?.trim() || null,
      story_source: f.story?.trim() ? 'curator' : null,
      host_name: f.host_name?.trim() || null,
      host_role: f.host_role?.trim() || null,
      since_year: f.since_year || null,
      best_time: f.best_time, best_moment: f.best_moment?.trim() || null,
      good_for: f.good_for, suggested_for: f.suggested_for,
      order_this: f.order_this?.trim() || null, insider_tip: f.insider_tip?.trim() || null, avoid_when: f.avoid_when?.trim() || null,
      moods: f.moods, noise: f.noise || null, price_per_person: f.price_per_person || null,
      opening_hours: f.opening_hours?.trim() || null,
      curation_status: status,
      ...(f.story?.trim() ? { story_updated_at: new Date().toISOString() } : {}),
      ...(status === 'ready' ? { is_active: true, curated_at: new Date().toISOString(), curated_by: user?.id ?? null } : {}),
      ...(status === 'passed' ? { is_active: false } : {}),
    };
    const { error } = await (supabase as any).from('pois').update(payload).eq('id', f.id);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(status === 'ready' ? `${f.name} is live — ${counts.ready + 1} / 300` : status === 'passed' ? 'Left out' : 'Saved');
    if (status !== 'candidate') { setOpen(null); setF(null); load(); }
  };

  if (open && f) {
    const hint = open.source_data || {};
    return (
      <div className="max-w-xl mx-auto pb-24">
        <button onClick={() => { setOpen(null); setF(null); }} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground mb-3"><ArrowLeft className="w-4 h-4" /> Candidates</button>
        <h1 className="font-display font-bold text-2xl">{open.name}</h1>
        {open.name_th && open.name_th !== open.name && <p className="text-muted-foreground">{open.name_th}</p>}
        <p className="text-xs text-muted-foreground mt-1">{open.category} · {open.district || 'Chiang Mai'} · {layerCount(f)}/{LAYER_COUNT} layers</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <a href={`https://www.google.com/maps/dir/?api=1&destination=${open.lat},${open.lng}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full border hairline text-sm"><Navigation className="w-4 h-4" /> Go there</a>
          {isHttpUrl(open.website) ? <a href={open.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full border hairline text-sm"><ExternalLink className="w-4 h-4" /> Website</a>
          : open.website ? <span className="inline-flex items-center h-9 px-3 text-sm text-muted-foreground break-all">{open.website}</span> : null}
          {open.phone && <a href={`tel:${open.phone}`} className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full border hairline text-sm">{open.phone}</a>}
        </div>
        {(hint.cuisine || hint.description) && <p className="mt-2 text-xs text-muted-foreground">OpenStreetMap: {[hint.cuisine, hint.description].filter(Boolean).join(' · ')}</p>}

        <div className="mt-6 space-y-6">
          <Q n={1} title="Who's behind it, and since when?" hint="Ask their name. Only write what they tell you.">
            <div className="grid grid-cols-2 gap-2">
              <Input placeholder="Name (ป้าน้อย)" value={f.host_name || ''} onChange={(e) => setF({ ...f, host_name: e.target.value })} />
              <Input placeholder="Role (owner, chef)" value={f.host_role || ''} onChange={(e) => setF({ ...f, host_role: e.target.value })} />
            </div>
            <Input type="number" inputMode="numeric" placeholder="Since (year, CE)" value={f.since_year ?? ''} onChange={(e) => setF({ ...f, since_year: parseInt(e.target.value) || null })} />
          </Q>
          <Q n={2} title="Why does this place exist? The story." hint="Their words, not an ad. Two to four sentences. No 'best', no 'must-try'.">
            <Textarea rows={5} maxLength={1200} value={f.story || ''} onChange={(e) => setF({ ...f, story: e.target.value })} />
          </Q>
          <Q n={3} title="When is it at its best?">
            <Chips options={BEST_TIMES} value={f.best_time} max={2} onChange={(best_time) => setF({ ...f, best_time })} />
            <Input placeholder="The moment (e.g. before 11, when the light hits the back room)" maxLength={200} value={f.best_moment || ''} onChange={(e) => setF({ ...f, best_moment: e.target.value })} />
          </Q>
          <Q n={4} title="Who is it good for?">
            <Chips options={GOOD_FOR} value={f.good_for} max={4} onChange={(good_for) => setF({ ...f, good_for })} />
            <Chips options={SUGGESTED_FOR} value={f.suggested_for} max={4} onChange={(suggested_for) => setF({ ...f, suggested_for })} />
          </Q>
          <Q n={5} title="What should someone order or do?">
            <Input maxLength={200} placeholder="The chicken khao soi, not the beef" value={f.order_this || ''} onChange={(e) => setF({ ...f, order_this: e.target.value })} />
          </Q>
          <Q n={6} title="The insider tip" hint="What only a regular knows.">
            <Input maxLength={280} placeholder="Sit at the back table by the canal" value={f.insider_tip || ''} onChange={(e) => setF({ ...f, insider_tip: e.target.value })} />
          </Q>
          <Q n={7} title="When should people stay away?">
            <Input maxLength={200} placeholder="Saturday afternoons, when the tour buses stop" value={f.avoid_when || ''} onChange={(e) => setF({ ...f, avoid_when: e.target.value })} />
          </Q>
          <Q n={8} title="How does it feel?">
            <Chips options={EXPERIENCE_MOODS} value={f.moods} max={3} onChange={(moods) => setF({ ...f, moods })} />
            <Chips options={NOISE} value={f.noise ? [f.noise] : []} max={1} onChange={(v) => setF({ ...f, noise: v[0] || null })} />
          </Q>
          <Q n={9} title="Roughly what does it cost per person? (฿)">
            <Input type="number" inputMode="numeric" value={f.price_per_person ?? ''} onChange={(e) => setF({ ...f, price_per_person: parseInt(e.target.value) || null })} />
          </Q>
          <Q n={10} title="Opening hours — as they really are" hint="Prefilled from OpenStreetMap when it had them. Check on the door.">
            <Input placeholder="Tu-Su 09:30-17:00" value={f.opening_hours || ''} onChange={(e) => setF({ ...f, opening_hours: e.target.value })} />
          </Q>
        </div>

        <div className="fixed bottom-0 inset-x-0 bg-background/95 backdrop-blur border-t hairline p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="max-w-xl mx-auto grid grid-cols-3 gap-2">
            <Button variant="outline" disabled={busy} onClick={() => save('passed')} className="gap-1.5"><XCircle className="w-4 h-4" /> Not for us</Button>
            <Button variant="outline" disabled={busy} onClick={() => save('candidate')} className="gap-1.5"><Save className="w-4 h-4" /> Save</Button>
            <Button disabled={busy} onClick={() => save('ready')} className="gap-1.5">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />} Ready</Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto">
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mb-4">
        <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent mb-1">Curation · Chiang Mai</p>
        <h1 className="font-display font-bold text-3xl">Field kit</h1>
        <p className="text-sm text-muted-foreground mt-1">
          <strong className="text-foreground">{counts.ready} / 300</strong> ready · {counts.candidate} candidates from OpenStreetMap waiting for a visit.
        </p>
      </motion.div>

      <div className="flex gap-1.5 overflow-x-auto pb-2 -mx-1 px-1">
        <button onClick={nearMe} className={`shrink-0 inline-flex items-center gap-1.5 h-9 px-3 rounded-full border text-sm ${here ? 'bg-accent text-accent-foreground border-transparent' : 'hairline'}`}><Crosshair className="w-4 h-4" /> Near me</button>
        {ZONES.map((z) => (
          <button key={z} onClick={() => { setHere(null); setZone(z); }} className={`shrink-0 h-9 px-3 rounded-full border text-sm ${zone === z && !here ? 'bg-accent text-accent-foreground border-transparent' : 'hairline'}`}>{z}</button>
        ))}
      </div>

      {loading ? (
        <div className="text-center py-12 text-muted-foreground"><Loader2 className="w-5 h-5 animate-spin inline mr-2" /> Loading…</div>
      ) : list.length === 0 ? (
        <p className="text-center py-12 text-muted-foreground text-sm">No candidates here — every place in this zone has been visited.</p>
      ) : (
        <div className="mt-2 surface-1 border hairline rounded-xl divide-y hairline">
          {list.map(({ r, d }) => (
            <button key={r.id} onClick={() => start(r)} className="w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-secondary/40">
              <MapPin className="w-4 h-4 text-accent shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold truncate">{r.name}{r.name_th && r.name_th !== r.name ? <span className="text-muted-foreground font-normal"> · {r.name_th}</span> : null}</p>
                <p className="text-[11px] text-muted-foreground truncate">{r.category}{r.district ? ` · ${r.district}` : ''}{r.source_data?.opening_hours ? ` · ${r.source_data.opening_hours}` : ''}</p>
              </div>
              {d != null && <span className="text-[11px] font-mono-data text-muted-foreground shrink-0">{d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`}</span>}
            </button>
          ))}
        </div>
      )}
      {!loading && matched !== null && matched > list.length && (
        <p className="mt-2 text-[11px] text-muted-foreground">Showing {list.length} of {matched}{here ? ' — nearest first' : ''}. Mark some ready or passed to see more.</p>
      )}
      <p className="mt-4 text-[11px] text-muted-foreground">Candidate places © OpenStreetMap contributors (ODbL).</p>
    </div>
  );
};

export default AdminCurate;
