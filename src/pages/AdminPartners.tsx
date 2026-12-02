import { useCallback, useEffect, useState } from 'react';
import { Loader2, Plus, Printer } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { passApi, refUrl, type Partner, type PartnerKind, type PassRoute } from '@/admin/passApi';
import { PageHead, Field, MockBanner, selectCls } from '@/admin/PassBits';

const DEFAULT_PCT: Record<PartnerKind, number> = { hotel: 15, creator: 5, ota: 20 };
const blank = (): Partner => ({ id: '', kind: 'hotel', name: '', ref_code: '', commission_pct: 15, contact_email: '', payout_details: {}, active: true });

const AdminPartners = () => {
  const [partners, setPartners] = useState<Partner[] | null>(null);
  const [routes, setRoutes] = useState<PassRoute[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<Partner | null>(null);
  const [qrFor, setQrFor] = useState<Partner | null>(null);
  const [slug, setSlug] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const [p, r] = await Promise.all([passApi.listPartners(), passApi.listRoutes()]);
      setPartners(p); setRoutes(r); setError(null);
      setSlug((s) => s || r.find((x) => x.status === 'live')?.slug || r[0]?.slug || '');
    } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const save = async () => {
    if (!edit) return;
    if (!edit.name.trim()) return toast.error('Name is required');
    setSaving(true);
    try { await passApi.savePartner({ ...edit, name: edit.name.trim(), contact_email: edit.contact_email?.trim() || null }); toast.success('Partner saved'); setEdit(null); load(); }
    catch (e) { toast.error((e as Error).message); }
    setSaving(false);
  };

  const url = qrFor && slug ? refUrl(slug, qrFor.ref_code) : '';

  return (
    <div className="p-4 md:p-6 max-w-4xl space-y-4">
      <PageHead title="Partners" hint="Hotels, creators and OTAs. A partner's QR opens the pass page with their ref code, so the sale is attributed to them."
        actions={<Button size="sm" onClick={() => setEdit(blank())}><Plus className="w-4 h-4 mr-1" /> New partner</Button>} />
      <MockBanner />
      {error && <p className="text-sm text-destructive">Couldn't load: {error}</p>}
      {!partners && !error && <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />}

      {edit && (
        <section className="rounded-xl border hairline surface-1 p-4 grid gap-3 sm:grid-cols-3">
          <Field label="Kind">
            <select className={selectCls} value={edit.kind} onChange={(e) => { const k = e.target.value as PartnerKind; setEdit({ ...edit, kind: k, commission_pct: edit.id ? edit.commission_pct : DEFAULT_PCT[k] }); }}>
              <option value="hotel">Hotel</option><option value="creator">Creator</option><option value="ota">OTA</option>
            </select>
          </Field>
          <Field label="Name" className="sm:col-span-2"><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
          <Field label="Ref code"><Input value={edit.ref_code} onChange={(e) => setEdit({ ...edit, ref_code: e.target.value.toUpperCase() })} placeholder="SINO" /></Field>
          <Field label="Commission %"><Input type="number" min={0} max={100} step="0.5" value={edit.commission_pct} onChange={(e) => setEdit({ ...edit, commission_pct: Number(e.target.value) })} /></Field>
          <Field label="Contact email"><Input type="email" value={edit.contact_email ?? ''} onChange={(e) => setEdit({ ...edit, contact_email: e.target.value })} /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Active</label>
          <div className="sm:col-span-3 flex gap-2">
            <Button size="sm" disabled={saving} onClick={save}>{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save'}</Button>
            <Button size="sm" variant="ghost" onClick={() => setEdit(null)}>Cancel</Button>
          </div>
        </section>
      )}

      <ul className="space-y-2">
        {partners?.map((p) => (
          <li key={p.id} className={`rounded-xl border hairline surface-1 p-3 flex flex-wrap items-center justify-between gap-3 ${p.active ? '' : 'opacity-60'}`}>
            <div className="min-w-0">
              <div className="font-semibold text-sm">{p.name} <span className="text-[11px] text-muted-foreground uppercase">{p.kind}</span></div>
              <div className="text-xs text-muted-foreground">Code <b>{p.ref_code}</b> · {p.commission_pct}%{p.contact_email ? ` · ${p.contact_email}` : ''}{p.active ? '' : ' · inactive'}</div>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setQrFor(p)}>QR</Button>
              <Button size="sm" variant="ghost" onClick={() => setEdit(p)}>Edit</Button>
            </div>
          </li>
        ))}
      </ul>

      {qrFor && (
        <section className="rounded-xl border hairline surface-1 p-4 space-y-3 print:border-0">
          <div className="flex flex-wrap items-end gap-3 print:hidden">
            <Field label="Route" className="min-w-[220px]">
              <select className={selectCls} value={slug} onChange={(e) => setSlug(e.target.value)}>
                {routes.map((r) => <option key={r.id} value={r.slug}>{r.title_en || r.slug}{r.status !== 'live' ? ` (${r.status})` : ''}</option>)}
              </select>
            </Field>
            <Button size="sm" onClick={() => window.print()} disabled={!url}><Printer className="w-4 h-4 mr-1" /> Print</Button>
            <Button size="sm" variant="ghost" onClick={() => setQrFor(null)}>Close</Button>
          </div>
          {url ? (
            <div className="flex flex-col items-center gap-2 py-4">
              <div className="text-sm font-semibold">{qrFor.name}</div>
              <QRCodeSVG value={url} size={220} marginSize={2} />
              <code className="text-xs break-all text-center max-w-sm">{url}</code>
              <Button size="sm" variant="ghost" className="print:hidden" onClick={() => navigator.clipboard?.writeText(url).then(() => toast.success('Link copied'))}>Copy link</Button>
            </div>
          ) : <p className="text-sm text-muted-foreground">Create a route first.</p>}
        </section>
      )}
    </div>
  );
};

export default AdminPartners;
