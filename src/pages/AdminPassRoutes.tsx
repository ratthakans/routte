import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, Plus, ArrowUp, ArrowDown, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import {
  passApi, routeTotals, baht, VIBES, budgetCap,
  type PassRoute, type PassStop, type PoiLite, type RouteStatus,
} from '@/admin/passApi';
import { PageHead, Field, MockBanner, selectCls } from '@/admin/PassBits';

const blankRoute = (): PassRoute => ({
  id: '', slug: '', city: 'Phuket', area: 'Old Town', vibe: 'heritage_local', title_th: '', title_en: '',
  blurb_th: '', blurb_en: '', price_thb: 1290, store_value_thb: 1550, kind: 'full', status: 'draft', curator_partner_id: null,
});
const blankStop = (position: number): PassStop => ({
  route_id: '', position, poi_id: null, time_slot: '09:00', title_th: '', title_en: '', menu_th: '', menu_en: '',
  store_value_thb: 400, merchant_budget_thb: 180, story_th: '', story_en: '', audio_url: null,
});
const STATUS_CLS: Record<RouteStatus, string> = {
  live: 'bg-emerald-500/15 text-emerald-600', draft: 'bg-secondary text-muted-foreground', paused: 'bg-amber-500/15 text-amber-600',
};

const PoiPicker = ({ city, value, onPick }: { city: string; value?: string; onPick: (p: PoiLite) => void }) => {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<PoiLite[]>([]);
  useEffect(() => {
    if (q.trim().length < 2) { setHits([]); return; }
    let live = true;
    const t = setTimeout(() => passApi.searchPois(q, city).then((r) => live && setHits(r)).catch(() => live && setHits([])), 250);
    return () => { live = false; clearTimeout(t); };
  }, [q, city]);
  return (
    <div className="relative">
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={value ? `Venue: ${value} — search to change` : `Search venues in ${city}`} />
      {hits.length > 0 && (
        <ul className="absolute z-10 mt-1 w-full rounded-md border hairline bg-background shadow-lg max-h-48 overflow-auto">
          {hits.map((p) => (
            <li key={p.id}>
              <button type="button" className="w-full text-left px-3 py-2 text-sm hover:bg-secondary/60"
                onClick={() => { onPick(p); setQ(''); setHits([]); }}>{p.name} <span className="text-xs text-muted-foreground">· {p.city}</span></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const Editor = ({ initial, initialStops, onClose, onSaved }: {
  initial: PassRoute; initialStops: PassStop[]; onClose: () => void; onSaved: () => void;
}) => {
  const [route, setRoute] = useState(initial);
  const [stops, setStops] = useState<PassStop[]>(initialStops);
  const [saving, setSaving] = useState(false);
  const t = useMemo(() => routeTotals(route, stops), [route, stops]);
  const set = <K extends keyof PassRoute>(k: K, v: PassRoute[K]) => setRoute((r) => ({ ...r, [k]: v }));
  const setStop = (i: number, patch: Partial<PassStop>) => setStops((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: number) => setStops((s) => {
    const n = [...s]; const j = i + d; if (j < 0 || j >= n.length) return s;
    [n[i], n[j]] = [n[j], n[i]]; return n;
  });
  const num = (v: string) => (v === '' ? 0 : Number(v));

  const save = async (status?: RouteStatus) => {
    setSaving(true);
    try {
      await passApi.saveRoute({ ...route, status: status ?? route.status }, stops);
      toast.success('Route saved'); onSaved();
    } catch (e) { toast.error((e as Error).message); }
    setSaving(false);
  };

  return (
    <div className="space-y-4">
      <PageHead title={route.id ? 'Edit route' : 'New route'} actions={<Button variant="ghost" size="sm" onClick={onClose}>Back to routes</Button>} />

      <section className="rounded-xl border hairline surface-1 p-4 grid gap-3 sm:grid-cols-4">
        <Field label="City"><Input value={route.city} onChange={(e) => set('city', e.target.value)} /></Field>
        <Field label="Area"><Input value={route.area} onChange={(e) => set('area', e.target.value)} /></Field>
        <Field label="Vibe">
          <select className={selectCls} value={route.vibe} onChange={(e) => set('vibe', e.target.value as PassRoute['vibe'])}>
            {VIBES.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
          </select>
        </Field>
        <Field label="Kind">
          <select className={selectCls} value={route.kind} onChange={(e) => set('kind', e.target.value as PassRoute['kind'])}>
            <option value="full">Full — 4 stops</option><option value="half">Half — 3 stops</option>
          </select>
        </Field>
        <Field label="Slug (routte.to/pass/…)" className="sm:col-span-2"><Input value={route.slug} onChange={(e) => set('slug', e.target.value.toLowerCase())} placeholder="phuket-old-town-heritage" /></Field>
        <Field label="Price (฿)"><Input type="number" min={0} value={route.price_thb} onChange={(e) => set('price_thb', num(e.target.value))} /></Field>
        <Field label="Store value (฿)"><Input type="number" min={0} value={route.store_value_thb} onChange={(e) => set('store_value_thb', num(e.target.value))} /></Field>
        <Field label="Title TH" className="sm:col-span-2"><Input value={route.title_th} onChange={(e) => set('title_th', e.target.value)} /></Field>
        <Field label="Title EN" className="sm:col-span-2"><Input value={route.title_en} onChange={(e) => set('title_en', e.target.value)} /></Field>
        <Field label="Blurb TH" className="sm:col-span-2"><Textarea rows={2} value={route.blurb_th} onChange={(e) => set('blurb_th', e.target.value)} /></Field>
        <Field label="Blurb EN" className="sm:col-span-2"><Textarea rows={2} value={route.blurb_en} onChange={(e) => set('blurb_en', e.target.value)} /></Field>
      </section>

      <section className={`rounded-xl border p-4 text-sm grid gap-2 sm:grid-cols-5 ${t.overBudget ? 'border-destructive/50 bg-destructive/5' : 'hairline surface-1'}`}>
        <div><div className="text-[11px] text-muted-foreground">Price</div><b>{baht(route.price_thb)}</b></div>
        <div><div className="text-[11px] text-muted-foreground">Stops store value</div><b>{baht(t.storeValue)}</b>
          {t.storeValue !== route.store_value_thb && <div className="text-[11px] text-amber-600">route says {baht(route.store_value_thb)}</div>}</div>
        <div><div className="text-[11px] text-muted-foreground">Merchant budget</div><b className={t.overBudget ? 'text-destructive' : ''}>{baht(t.budget)}</b>
          <div className="text-[11px] text-muted-foreground">cap {baht(t.cap)}</div></div>
        <div><div className="text-[11px] text-muted-foreground">Left after merchants</div><b>{baht(t.margin)}</b>
          <div className="text-[11px] text-muted-foreground">before hotel 15% ({baht(route.price_thb * 0.15)})</div></div>
        <div><div className="text-[11px] text-muted-foreground">Stops</div><b className={t.complete ? '' : 'text-amber-600'}>{t.stops}/{t.expectedStops}</b></div>
        {t.overBudget && <p className="sm:col-span-5 text-xs text-destructive">Merchant budget is over {baht(budgetCap(route.price_thb))} — this route can't go live until it's brought down.</p>}
      </section>

      {stops.map((s, i) => (
        <section key={i} className="rounded-xl border hairline surface-1 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-sm">Stop {i + 1}{s.poi_name ? ` · ${s.poi_name}` : ''}</h3>
            <div className="flex gap-1">
              <Button size="icon" variant="ghost" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="w-4 h-4" /></Button>
              <Button size="icon" variant="ghost" aria-label="Move down" disabled={i === stops.length - 1} onClick={() => move(i, 1)}><ArrowDown className="w-4 h-4" /></Button>
              <Button size="icon" variant="ghost" aria-label="Remove stop" onClick={() => setStops((x) => x.filter((_, j) => j !== i))}><Trash2 className="w-4 h-4" /></Button>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-4">
            <Field label="Venue" className="sm:col-span-2"><PoiPicker city={route.city} value={s.poi_name} onPick={(p) => setStop(i, { poi_id: p.id, poi_name: p.name })} /></Field>
            <Field label="Time slot"><Input type="time" value={s.time_slot} onChange={(e) => setStop(i, { time_slot: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Store ฿"><Input type="number" min={0} value={s.store_value_thb} onChange={(e) => setStop(i, { store_value_thb: num(e.target.value) })} /></Field>
              <Field label="Merchant ฿"><Input type="number" min={0} value={s.merchant_budget_thb} onChange={(e) => setStop(i, { merchant_budget_thb: num(e.target.value) })} /></Field>
            </div>
            <Field label="Title TH"><Input value={s.title_th} onChange={(e) => setStop(i, { title_th: e.target.value })} /></Field>
            <Field label="Title EN"><Input value={s.title_en} onChange={(e) => setStop(i, { title_en: e.target.value })} /></Field>
            <Field label="Menu TH (what the guest gets)"><Input value={s.menu_th} onChange={(e) => setStop(i, { menu_th: e.target.value })} /></Field>
            <Field label="Menu EN"><Input value={s.menu_en} onChange={(e) => setStop(i, { menu_en: e.target.value })} /></Field>
            <Field label="Story TH" className="sm:col-span-2"><Textarea rows={2} value={s.story_th} onChange={(e) => setStop(i, { story_th: e.target.value })} /></Field>
            <Field label="Story EN" className="sm:col-span-2"><Textarea rows={2} value={s.story_en} onChange={(e) => setStop(i, { story_en: e.target.value })} /></Field>
          </div>
        </section>
      ))}
      <Button variant="outline" size="sm" disabled={stops.length >= t.expectedStops} onClick={() => setStops((s) => [...s, blankStop(s.length + 1)])}>
        <Plus className="w-4 h-4 mr-1" /> Add stop
      </Button>

      <div className="flex flex-wrap gap-2 pt-2 border-t hairline">
        <Button disabled={saving} onClick={() => save()}>{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save'}</Button>
        {route.status !== 'live' && <Button variant="outline" disabled={saving} onClick={() => save('live')}>Save & go live</Button>}
        {route.status === 'live' && <Button variant="outline" disabled={saving} onClick={() => save('paused')}>Save & pause</Button>}
      </div>
    </div>
  );
};

const AdminPassRoutes = () => {
  const [routes, setRoutes] = useState<PassRoute[] | null>(null);
  const [totals, setTotals] = useState<Record<string, ReturnType<typeof routeTotals>>>({});
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ route: PassRoute; stops: PassStop[] } | null>(null);

  const load = useCallback(async () => {
    try {
      const rs = await passApi.listRoutes();
      const entries = await Promise.all(rs.map(async (r) => [r.id, routeTotals(r, await passApi.listStops(r.id))] as const));
      setTotals(Object.fromEntries(entries)); setRoutes(rs); setError(null);
    } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const open = async (r: PassRoute) => {
    try { setEditing({ route: r, stops: await passApi.listStops(r.id) }); } catch (e) { toast.error((e as Error).message); }
  };
  const flip = async (r: PassRoute, status: RouteStatus) => {
    if (status === 'paused' && !window.confirm(`Pause "${r.title_en || r.slug}"? New buyers can't purchase it; existing passes keep working.`)) return;
    try { await passApi.setRouteStatus(r, status); toast.success(`Route ${status}`); load(); } catch (e) { toast.error((e as Error).message); }
  };

  if (editing) {
    return <div className="p-4 md:p-6 max-w-4xl"><Editor key={editing.route.id || 'new'} initial={editing.route} initialStops={editing.stops}
      onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} /></div>;
  }
  return (
    <div className="p-4 md:p-6 max-w-4xl space-y-4">
      <PageHead title="Route builder" hint="City → area → Vibe → stops. Each route is one sellable pass."
        actions={<Button size="sm" onClick={() => setEditing({ route: blankRoute(), stops: [1, 2, 3, 4].map(blankStop) })}><Plus className="w-4 h-4 mr-1" /> New route</Button>} />
      <MockBanner />
      {error && <p className="text-sm text-destructive">Couldn't load: {error}</p>}
      {!routes && !error && <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />}
      {routes?.length === 0 && <p className="text-sm text-muted-foreground">No routes yet.</p>}
      <ul className="space-y-2">
        {routes?.map((r) => {
          const t = totals[r.id];
          return (
            <li key={r.id} className="rounded-xl border hairline surface-1 p-3 flex flex-wrap items-center justify-between gap-3">
              <button className="text-left min-w-0" onClick={() => open(r)}>
                <div className="font-semibold text-sm truncate">{r.title_en || r.slug}</div>
                <div className="text-xs text-muted-foreground">
                  {r.city} · {r.area} · {VIBES.find((v) => v.value === r.vibe)?.label} · {baht(r.price_thb)}
                  {t && <> · budget {baht(t.budget)}/{baht(t.cap)} · {t.stops}/{t.expectedStops} stops</>}
                </div>
                {t?.overBudget && <div className="text-xs text-destructive">Over budget</div>}
              </button>
              <div className="flex items-center gap-2">
                <span className={`text-[11px] px-2 py-0.5 rounded-full ${STATUS_CLS[r.status]}`}>{r.status}</span>
                {r.status !== 'live' && <Button size="sm" variant="outline" onClick={() => flip(r, 'live')}>Go live</Button>}
                {r.status === 'live' && <Button size="sm" variant="outline" onClick={() => flip(r, 'paused')}>Pause</Button>}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export default AdminPassRoutes;
