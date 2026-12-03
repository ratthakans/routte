import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Plus, ArrowUp, ArrowDown, Trash2, Check, X, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import {
  passApi, routeTotals, thb, satangFromBaht, bahtFromSatang, VIBES, SLUG_RE,
  type PassRoute, type PassStop, type PoiLite, type RouteStatus,
} from '@/admin/passApi';
import { Field, MockBanner, selectCls, InlineError, AuditTrail } from '@/admin/PassBits';
import { PageActions, LoadingState, ErrorState, EmptyState } from '@/admin/ui';
import { useConfirm } from '@/admin/useConfirm';
import { PnlTable } from '@/admin/PnlTable';

const blankRoute = (): PassRoute => ({
  id: '', slug: '', city: 'Phuket', area: 'Old Town', vibe: 'heritage_local', kind: 'full', title_th: '', title_en: '',
  blurb_th: '', blurb_en: '', hero_url: null, price_satang: 129000, store_value_satang: 155000, valid_days: 30,
  status: 'draft', curator_partner_id: null,
});
const blankStop = (): PassStop => ({
  id: '', route_id: '', position: 0, poi_id: null, time_slot: '09:00', title_th: '', title_en: '', menu_th: '', menu_en: '',
  why_th: '', why_en: '', story_th: '', story_en: '', audio_url: null, store_value_satang: 40000, merchant_budget_satang: 18000,
});
const STATUS_CLS: Record<RouteStatus, string> = {
  live: 'bg-emerald-500/15 text-emerald-600', draft: 'bg-secondary text-muted-foreground', paused: 'bg-amber-500/15 text-amber-600',
};

// Baht on screen, satang in the data. Keeps what is typed ("12.") while editing.
const MoneyInput = ({ satang, onChange, disabled }: { satang: number; onChange: (s: number) => void; disabled?: boolean }) => {
  const [text, setText] = useState(bahtFromSatang(satang));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (satangFromBaht(text) !== satang) setText(bahtFromSatang(satang)); }, [satang]);
  return <Input type="number" min={0} step="0.5" disabled={disabled} value={text} onChange={(e) => { setText(e.target.value); onChange(satangFromBaht(e.target.value)); }} />;
};

const PoiPicker = ({ city, value, onPick, disabled }: { city: string; value?: string; onPick: (p: PoiLite) => void; disabled?: boolean }) => {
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
      <Input disabled={disabled} value={q} onChange={(e) => setQ(e.target.value)} placeholder={value ? `${value} — search to change` : `Search venues in ${city}`} />
      {hits.length > 0 && (
        <ul className="absolute z-20 mt-1 w-full rounded-md border hairline bg-background shadow-lg max-h-48 overflow-auto">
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
  const confirm = useConfirm();
  const [route, setRoute] = useState(initial);
  const [stops, setStops] = useState<PassStop[]>(initialStops);
  const [sold, setSold] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [auditKey, setAuditKey] = useState(0);
  const t = useMemo(() => routeTotals(route, stops), [route, stops]);
  // Stops keep their id (redemptions point at them). Once the route is live or passes have
  // been sold, venues, order and money are frozen; texts stay editable.
  const frozen = !!route.id && (route.status === 'live' || sold > 0);
  const frozenForGood = sold > 0;       // pausing does not unlock what guests already bought
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => { if (initial.id) passApi.countSold(initial.id).then(setSold, () => setSold(0)); }, [initial.id]);

  const set = <K extends keyof PassRoute>(k: K, v: PassRoute[K]) => setRoute((r) => ({ ...r, [k]: v }));
  const setStop = (i: number, patch: Partial<PassStop>) => setStops((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  // Swap content but keep each slot's id and position.
  const move = (i: number, d: number) => setStops((s) => {
    const j = i + d; if (j < 0 || j >= s.length) return s;
    const n = [...s]; const a = n[i]; const b = n[j];
    n[i] = { ...b, id: a.id, position: a.position, route_id: a.route_id };
    n[j] = { ...a, id: b.id, position: b.position, route_id: b.route_id };
    return n;
  });

  const persist = async (): Promise<PassRoute | null> => {
    if (!SLUG_RE.test(route.slug)) { setError('Slug: 3–80 lowercase letters, numbers and dashes.'); return null; }
    if (route.store_value_satang < route.price_satang) { setError('Store value must be at least the price.'); return null; }
    const saved = await passApi.saveRoute(route, stops);
    setRoute(saved); setAuditKey((k) => k + 1);
    return saved;
  };
  const run = async (fn: () => Promise<void>) => {
    setSaving(true); setError(null);
    try { await fn(); } catch (e) {
      const m = (e as Error).message;
      setError(m.includes('route_locked') ? 'Passes have been sold on this route: venues, slots, order and money can no longer change. Nothing was saved.' : m);
      top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    setSaving(false);
  };
  const save = () => run(async () => { const s = await persist(); if (s) { toast.success('Route saved'); onSaved(); } });
  const goLive = () => run(async () => {
    const s = await persist(); if (!s) return;
    await passApi.setRouteStatus(s.id, 'live');
    toast.success('Route is live'); onSaved();
  });
  const pause = () => run(async () => {
    if (!(await confirm({
      title: 'Pause this route?', description: 'New buyers cannot purchase it; passes already sold keep working.',
      details: [{ label: 'Route', value: route.title_en || route.slug }, { label: 'Passes sold', value: String(sold) }], confirmLabel: 'Pause route',
    }))) return;
    await passApi.setRouteStatus(route.id, 'paused'); toast.success('Route paused'); onSaved();
  });

  return (
    <div className="space-y-4" ref={top}>
      <PageActions><Button variant="ghost" size="sm" onClick={onClose}>Back to routes</Button></PageActions>
      <InlineError message={error} />
      {frozen && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm flex items-start gap-2">
          <Lock className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{frozenForGood
            ? `${sold} pass${sold === 1 ? ' has' : 'es have'} been sold on this route: venues, order and money can't change any more, because they are what guests bought. Texts, titles and stories can still be edited. To change the route itself, make a new one.`
            : 'This route is live: pause it to change venues, order and money. Texts, titles and stories can be edited now.'}</span>
        </div>
      )}

      <section className="rounded-xl border hairline surface-1 p-4 grid gap-3 sm:grid-cols-4">
        <Field label="City"><Input value={route.city} onChange={(e) => set('city', e.target.value)} /></Field>
        <Field label="Area"><Input value={route.area} onChange={(e) => set('area', e.target.value)} /></Field>
        <Field label="Vibe">
          <select className={selectCls} value={route.vibe} onChange={(e) => set('vibe', e.target.value as PassRoute['vibe'])}>
            {VIBES.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
          </select>
        </Field>
        <Field label="Kind">
          <select className={selectCls} disabled={frozen} value={route.kind} onChange={(e) => set('kind', e.target.value as PassRoute['kind'])}>
            <option value="full">Full — 4 stops</option><option value="half">Half — 3 stops</option>
          </select>
        </Field>
        <Field label="Slug (routte.to/pass/…)" className="sm:col-span-2"><Input value={route.slug} onChange={(e) => set('slug', e.target.value.toLowerCase())} placeholder="phuket-old-town-heritage" /></Field>
        <Field label="Price (฿)"><MoneyInput disabled={frozen} satang={route.price_satang} onChange={(v) => set('price_satang', v)} /></Field>
        <Field label="Store value (฿)"><MoneyInput disabled={frozen} satang={route.store_value_satang} onChange={(v) => set('store_value_satang', v)} /></Field>
        <Field label="Valid for (days)"><Input type="number" min={1} max={365} value={route.valid_days} onChange={(e) => set('valid_days', Math.max(1, Math.min(365, Number(e.target.value) || 30)))} /></Field>
        <Field label="Title TH" className="sm:col-span-2"><Input value={route.title_th} onChange={(e) => set('title_th', e.target.value)} /></Field>
        <Field label="Title EN" className="sm:col-span-2"><Input value={route.title_en} onChange={(e) => set('title_en', e.target.value)} /></Field>
        <Field label="Blurb TH" className="sm:col-span-2"><Textarea rows={2} value={route.blurb_th ?? ''} onChange={(e) => set('blurb_th', e.target.value)} /></Field>
        <Field label="Blurb EN" className="sm:col-span-2"><Textarea rows={2} value={route.blurb_en ?? ''} onChange={(e) => set('blurb_en', e.target.value)} /></Field>
      </section>

      {/* Stays in view while the stop numbers are typed. */}
      <section className="sticky top-0 z-10 rounded-xl border hairline bg-background/95 backdrop-blur p-3 text-sm grid gap-3 md:grid-cols-[repeat(4,auto)_1fr] items-start">
        <div><div className="text-[11px] text-muted-foreground">Price</div><b>{thb(route.price_satang)}</b></div>
        <div><div className="text-[11px] text-muted-foreground">Stop values</div><b className={t.value === route.store_value_satang ? '' : 'text-destructive'}>{thb(t.value)}</b>
          <div className="text-[11px] text-muted-foreground">route {thb(route.store_value_satang)}</div></div>
        <div><div className="text-[11px] text-muted-foreground">Merchant budget</div><b className={t.budget >= route.price_satang ? 'text-destructive' : ''}>{thb(t.budget)}</b></div>
        <div><div className="text-[11px] text-muted-foreground">Left after merchants</div><b>{thb(t.margin)}</b>
          <div className="text-[11px] text-muted-foreground">channels below</div></div>
        <ul className="text-xs space-y-0.5">
          {t.checks.map((c) => (
            <li key={c.key} className={`flex items-center gap-1.5 ${c.ok ? 'text-muted-foreground' : 'text-destructive'}`}>
              {c.ok ? <Check className="w-3 h-3 text-emerald-500" /> : <X className="w-3 h-3" />} {c.label}
            </li>
          ))}
        </ul>
      </section>

      <PnlTable priceSatang={route.price_satang} merchantSatang={t.budget} />

      {stops.map((s, i) => (
        <section key={s.id || `new-${i}`} className="rounded-xl border hairline surface-1 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-sm">Stop {i + 1}{s.poi_name ? ` · ${s.poi_name}` : ''}</h3>
            <div className="flex gap-1">
              <Button size="icon" variant="ghost" aria-label="Move up" disabled={frozen || i === 0} onClick={() => move(i, -1)}><ArrowUp className="w-4 h-4" /></Button>
              <Button size="icon" variant="ghost" aria-label="Move down" disabled={frozen || i === stops.length - 1} onClick={() => move(i, 1)}><ArrowDown className="w-4 h-4" /></Button>
              {i === stops.length - 1 && (
                <Button size="icon" variant="ghost" aria-label="Remove last stop" disabled={frozen} onClick={() => setStops((x) => x.slice(0, -1))}><Trash2 className="w-4 h-4" /></Button>
              )}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-4">
            <Field label="Venue" className="sm:col-span-2"><PoiPicker disabled={frozen} city={route.city} value={s.poi_name} onPick={(p) => setStop(i, { poi_id: p.id, poi_name: p.name })} /></Field>
            <Field label="Time slot"><Input type="time" disabled={frozen} value={s.time_slot} onChange={(e) => setStop(i, { time_slot: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Store ฿"><MoneyInput disabled={frozen} satang={s.store_value_satang} onChange={(v) => setStop(i, { store_value_satang: v })} /></Field>
              <Field label="Merchant ฿"><MoneyInput disabled={frozen} satang={s.merchant_budget_satang} onChange={(v) => setStop(i, { merchant_budget_satang: v })} /></Field>
            </div>
            <Field label="Title TH"><Input value={s.title_th} onChange={(e) => setStop(i, { title_th: e.target.value })} /></Field>
            <Field label="Title EN"><Input value={s.title_en} onChange={(e) => setStop(i, { title_en: e.target.value })} /></Field>
            <Field label="Menu TH (what the guest gets)"><Input value={s.menu_th} onChange={(e) => setStop(i, { menu_th: e.target.value })} /></Field>
            <Field label="Menu EN"><Input value={s.menu_en} onChange={(e) => setStop(i, { menu_en: e.target.value })} /></Field>
            <Field label="Why Routte picked it TH" className="sm:col-span-2"><Input value={s.why_th ?? ''} onChange={(e) => setStop(i, { why_th: e.target.value })} /></Field>
            <Field label="Why Routte picked it EN" className="sm:col-span-2"><Input value={s.why_en ?? ''} onChange={(e) => setStop(i, { why_en: e.target.value })} /></Field>
            <Field label="Story TH" className="sm:col-span-2"><Textarea rows={2} value={s.story_th ?? ''} onChange={(e) => setStop(i, { story_th: e.target.value })} /></Field>
            <Field label="Story EN" className="sm:col-span-2"><Textarea rows={2} value={s.story_en ?? ''} onChange={(e) => setStop(i, { story_en: e.target.value })} /></Field>
          </div>
        </section>
      ))}
      <Button variant="outline" size="sm" disabled={frozen || stops.length >= t.expectedStops} onClick={() => setStops((s) => [...s, blankStop()])}>
        <Plus className="w-4 h-4 mr-1" /> Add stop
      </Button>

      <div className="flex flex-wrap items-center gap-2 pt-2 border-t hairline">
        <Button disabled={saving} onClick={save}>{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save'}</Button>
        {route.status !== 'live' && (
          <Button variant="outline" disabled={saving || !t.ready} onClick={goLive} title={t.ready ? undefined : 'Finish the checklist first'}>Save & go live</Button>
        )}
        {route.status === 'live' && <Button variant="outline" disabled={saving} onClick={pause}>Pause</Button>}
        {route.status !== 'live' && !t.ready && <span className="text-xs text-muted-foreground">Go live needs every item in the checklist ticked.</span>}
      </div>

      {route.id && <div className="pt-4 border-t hairline"><AuditTrail kind="pass_route" id={route.id} refreshKey={auditKey} /></div>}
    </div>
  );
};

const AdminPassRoutes = () => {
  const confirm = useConfirm();
  const [routes, setRoutes] = useState<PassRoute[] | null>(null);
  const [info, setInfo] = useState<Record<string, ReturnType<typeof routeTotals> & { sold: number }>>({});
  const [error, setError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<{ route: PassRoute; stops: PassStop[] } | null>(null);

  const load = useCallback(async () => {
    try {
      const rs = await passApi.listRoutes();
      const entries = await Promise.all(rs.map(async (r) => {
        const [st, sold] = await Promise.all([passApi.listStops(r.id), passApi.countSold(r.id)]);
        return [r.id, { ...routeTotals(r, st), sold }] as const;
      }));
      setInfo(Object.fromEntries(entries)); setRoutes(rs); setError(null);
    } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const open = async (r: PassRoute) => {
    try { setEditing({ route: r, stops: await passApi.listStops(r.id) }); } catch (e) { toast.error((e as Error).message); }
  };
  const flip = async (r: PassRoute, status: RouteStatus) => {
    setRowError((m) => ({ ...m, [r.id]: '' }));
    if (status === 'paused' && !(await confirm({
      title: `Pause "${r.title_en || r.slug}"?`, description: 'New buyers cannot purchase it; passes already sold keep working.',
      details: [{ label: 'Passes sold', value: String(info[r.id]?.sold ?? 0) }], confirmLabel: 'Pause route',
    }))) return;
    try { await passApi.setRouteStatus(r.id, status); toast.success(`Route ${status}`); load(); }
    catch (e) { setRowError((m) => ({ ...m, [r.id]: (e as Error).message })); }
  };

  if (editing) {
    return <Editor key={editing.route.id || 'new'} initial={editing.route} initialStops={editing.stops}
      onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />;
  }
  return (
    <div className="space-y-4">
      <PageActions><Button size="sm" onClick={() => setEditing({ route: blankRoute(), stops: [blankStop(), blankStop(), blankStop(), blankStop()] })}><Plus className="w-4 h-4 mr-1" /> New route</Button></PageActions>
      <MockBanner />
      {error && <ErrorState message={error} onRetry={load} />}
      {!routes && !error && <LoadingState />}
      {routes?.length === 0 && <EmptyState title="No routes yet." hint="Create the first Phuket route." />}
      <ul className="space-y-2">
        {routes?.map((r) => {
          const t = info[r.id];
          return (
            <li key={r.id} className="rounded-xl border hairline surface-1 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button className="text-left min-w-0" onClick={() => open(r)}>
                  <div className="font-semibold text-sm truncate">{r.title_en || r.slug}</div>
                  <div className="text-xs text-muted-foreground">
                    {r.city} · {r.area} · {VIBES.find((v) => v.value === r.vibe)?.label} · {thb(r.price_satang)}
                    {t && <> · budget {thb(t.budget)} · {t.stops}/{t.expectedStops} stops · {t.sold} sold</>}
                  </div>
                </button>
                <div className="flex items-center gap-2">
                  <span className={`text-[11px] px-2 py-0.5 rounded-full ${STATUS_CLS[r.status]}`}>{r.status}</span>
                  {r.status !== 'live' && <Button size="sm" variant="outline" onClick={() => flip(r, 'live')}>Go live</Button>}
                  {r.status === 'live' && <Button size="sm" variant="outline" onClick={() => flip(r, 'paused')}>Pause</Button>}
                </div>
              </div>
              <InlineError message={rowError[r.id] || null} />
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export default AdminPassRoutes;
