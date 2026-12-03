import { useCallback, useEffect, useState } from 'react';
import { Loader2, Plus, Printer } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import {
  passApi, refUrl, pctFromBp, bpFromPct, REF_RE, type Partner, type PartnerKind, type PassRoute, type PayoutAccount,
} from '@/admin/passApi';
import { Field, MockBanner, selectCls, InlineError, AuditTrail } from '@/admin/PassBits';
import { PageActions, LoadingState, ErrorState, EmptyState } from '@/admin/ui';
import { useConfirm } from '@/admin/useConfirm';

const DEFAULT_BP: Record<PartnerKind, number> = { hotel: 1500, creator: 500, ota: 2000 };
// Routte sells as an individual: partners are not juristic by default (no WHT unless seller mode is Company).
const blank = (): Partner => ({ id: '', kind: 'hotel', name: '', ref_code: '', commission_bp: 1500, contact_email: '', is_juristic: false, active: true });
const blankAcct = { bank: '', account_name: '', account_no: '', tax_id: '' };
const slugify = (n: string) => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

const AdminPartners = () => {
  const confirm = useConfirm();
  const [partners, setPartners] = useState<Partner[] | null>(null);
  const [routes, setRoutes] = useState<PassRoute[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<Partner | null>(null);
  const [acct, setAcct] = useState<Omit<PayoutAccount, 'partner_id'>>(blankAcct);
  const [formError, setFormError] = useState<string | null>(null);
  const [qrFor, setQrFor] = useState<Partner | null>(null);
  const [slug, setSlug] = useState('');
  const [saving, setSaving] = useState(false);
  const [auditKey, setAuditKey] = useState(0);

  const load = useCallback(async () => {
    try {
      const [p, r] = await Promise.all([passApi.listPartners(), passApi.listRoutes()]);
      setPartners(p); setRoutes(r); setError(null);
      setSlug((s) => s || r.find((x) => x.status === 'live')?.slug || r[0]?.slug || '');
    } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const openEdit = async (p: Partner) => {
    setFormError(null); setEdit(p);
    if (p.id) { const a = await passApi.getPayoutAccount(p.id).catch(() => null); setAcct(a ? { bank: a.bank ?? '', account_name: a.account_name ?? '', account_no: a.account_no ?? '', tax_id: a.tax_id ?? '' } : blankAcct); }
    else setAcct(blankAcct);
  };

  const save = async () => {
    if (!edit) return;
    setFormError(null);
    if (!edit.name.trim()) return setFormError('Name is required.');
    if (!REF_RE.test(edit.ref_code)) return setFormError('Ref code: 3–40 lowercase letters, numbers and dashes.');
    const prev = partners?.find((x) => x.id === edit.id);
    if (prev && prev.commission_bp !== edit.commission_bp && !(await confirm({
      title: `Change ${edit.name}'s commission?`,
      description: 'Applies to orders from now on. Orders already placed keep the commission they were sold with.',
      details: [{ label: 'From → to', value: `${pctFromBp(prev.commission_bp)}% → ${pctFromBp(edit.commission_bp)}%` }], confirmLabel: 'Change commission',
    }))) return;
    if (prev?.active && !edit.active && !(await confirm({
      title: `Deactivate ${edit.name}?`,
      description: 'QR codes and links already printed with this ref code stop earning commission for them.',
      confirmLabel: 'Deactivate', destructive: true,
    }))) return;
    setSaving(true);
    try { await passApi.savePartner({ ...edit, name: edit.name.trim(), contact_email: edit.contact_email?.trim() || null }, acct); toast.success('Partner saved'); setEdit(null); setAuditKey((k) => k + 1); load(); }
    catch (e) { setFormError((e as Error).message); }
    setSaving(false);
  };

  const url = qrFor && slug ? refUrl(slug, qrFor.ref_code) : '';

  return (
    <div className="space-y-4">
      <PageActions><Button size="sm" onClick={() => openEdit(blank())}><Plus className="w-4 h-4 mr-1" /> New partner</Button></PageActions>
      <MockBanner />
      {error && <ErrorState message={error} onRetry={load} />}
      {!partners && !error && <LoadingState />}

      {edit && (
        <section className="rounded-xl border hairline surface-1 p-4 grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-3"><InlineError message={formError} /></div>
          <Field label="Kind">
            <select className={selectCls} value={edit.kind} onChange={(e) => { const k = e.target.value as PartnerKind; setEdit({ ...edit, kind: k, commission_bp: edit.id ? edit.commission_bp : DEFAULT_BP[k] }); }}>
              <option value="hotel">Hotel</option><option value="creator">Creator</option><option value="ota">OTA</option>
            </select>
          </Field>
          <Field label="Name" className="sm:col-span-2"><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value, ref_code: edit.id || edit.ref_code ? edit.ref_code : slugify(e.target.value) })} /></Field>
          <Field label="Ref code (lowercase)"><Input value={edit.ref_code} onChange={(e) => setEdit({ ...edit, ref_code: e.target.value.toLowerCase() })} placeholder="sino" /></Field>
          <Field label="Commission %"><Input type="number" min={0} max={50} step="0.5" value={pctFromBp(edit.commission_bp)} onChange={(e) => setEdit({ ...edit, commission_bp: bpFromPct(e.target.value) })} /></Field>
          <Field label="Contact email"><Input type="email" value={edit.contact_email ?? ''} onChange={(e) => setEdit({ ...edit, contact_email: e.target.value })} /></Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" checked={edit.is_juristic} onChange={(e) => setEdit({ ...edit, is_juristic: e.target.checked })} />
            Company (juristic person) — 3% withholding applies only when the seller tax mode is Company (Payouts)
          </label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Active</label>
          <h4 className="sm:col-span-3 text-[11px] font-mono-data uppercase tracking-wider text-muted-foreground pt-1">Payout account (admin only)</h4>
          <Field label="Bank"><Input value={acct.bank ?? ''} onChange={(e) => setAcct({ ...acct, bank: e.target.value })} /></Field>
          <Field label="Account name"><Input value={acct.account_name ?? ''} onChange={(e) => setAcct({ ...acct, account_name: e.target.value })} /></Field>
          <Field label="Account number"><Input value={acct.account_no ?? ''} onChange={(e) => setAcct({ ...acct, account_no: e.target.value })} inputMode="numeric" /></Field>
          <Field label="Tax ID (for the withholding certificate)"><Input value={acct.tax_id ?? ''} onChange={(e) => setAcct({ ...acct, tax_id: e.target.value })} inputMode="numeric" /></Field>
          <div className="sm:col-span-3 flex gap-2">
            <Button size="sm" disabled={saving} onClick={save}>{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save'}</Button>
            <Button size="sm" variant="ghost" onClick={() => setEdit(null)}>Cancel</Button>
          </div>
          {edit.id && <div className="sm:col-span-3 pt-3 border-t hairline"><AuditTrail kind="partner" id={edit.id} refreshKey={auditKey} /></div>}
        </section>
      )}

      {partners?.length === 0 && <EmptyState title="No partners yet." hint="Add the first hotel, creator or OTA." />}
      <ul className="space-y-2">
        {partners?.map((p) => (
          <li key={p.id} className={`rounded-xl border hairline surface-1 p-3 flex flex-wrap items-center justify-between gap-3 ${p.active ? '' : 'opacity-60'}`}>
            <div className="min-w-0">
              <div className="font-semibold text-sm">{p.name} <span className="text-[11px] text-muted-foreground uppercase">{p.kind}</span></div>
              <div className="text-xs text-muted-foreground">
                Code <b>{p.ref_code}</b> · {pctFromBp(p.commission_bp)}%{p.is_juristic ? ' · WHT 3%' : ''}{p.contact_email ? ` · ${p.contact_email}` : ''}{p.active ? '' : ' · inactive'}
              </div>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setQrFor(p)}>QR</Button>
              <Button size="sm" variant="ghost" onClick={() => openEdit(p)}>Edit</Button>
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
