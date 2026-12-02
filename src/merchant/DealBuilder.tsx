import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Loader2, Plus, X, Store } from 'lucide-react';
import { toast } from 'sonner';
import {
  getBadgeCatalog, createDeal,
  type BadgeOption, type OverrideDraft,
} from '@/lib/merchant';
import { useMyVenue } from './useMyVenue';
import { errorText } from './errors';
import LoadError from './LoadError';

const DealBuilder = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  // The deal goes to the branch selected app-wide; switching here switches it
  // everywhere, so the Deals list this returns to shows the new deal.
  const { venues, venue, setVenue } = useMyVenue();
  const poiId = venue?.id ?? '';
  const [badges, setBadges] = useState<BadgeOption[]>([]);

  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<'percent' | 'freebie'>('percent');
  const [pct, setPct] = useState('15');
  const [item, setItem] = useState('');
  const [limit, setLimit] = useState('1');
  const [required, setRequired] = useState<string[]>([]);
  const [overrides, setOverrides] = useState<OverrideDraft[]>([]);
  const [saving, setSaving] = useState(false);

  const [badgesFailed, setBadgesFailed] = useState(false);
  const loadBadges = () => { setBadgesFailed(false); getBadgeCatalog().then(setBadges).catch(() => setBadgesFailed(true)); };
  useEffect(() => { loadBadges(); }, []);

  const toggleRequired = (id: string) =>
    setRequired((r) => (r.includes(id) ? r.filter((x) => x !== id) : [...r, id]));

  const addOverride = () => {
    const used = new Set(overrides.map((o) => o.badgeId));
    const first = badges.find((b) => !used.has(b.id));
    if (!first) return;
    setOverrides((o) => [...o, { badgeId: first.id, kind: 'percent', pct: 20 }]);
  };
  const setOverride = (i: number, patch: Partial<OverrideDraft>) =>
    setOverrides((o) => o.map((x, idx) => (idx === i ? { ...x, ...patch } : x)));
  const removeOverride = (i: number) => setOverrides((o) => o.filter((_, idx) => idx !== i));

  const save = async (submit: boolean) => {
    if (kind === 'percent' && (!pct || +pct <= 0 || +pct > 100)) { toast.error(t('merchant.dealBuilder.validDiscount')); return; }
    if (kind === 'freebie' && !item.trim()) { toast.error(t('merchant.dealBuilder.nameFreeItem')); return; }
    // Badge overrides get the same check: an emptied box used to save as "0% off".
    for (const o of overrides) {
      if (o.kind === 'percent' && !(typeof o.pct === 'number' && Number.isFinite(o.pct) && o.pct > 0 && o.pct <= 100)) { toast.error(t('merchant.dealBuilder.validDiscount')); return; }
      if (o.kind === 'freebie' && !o.item?.trim()) { toast.error(t('merchant.dealBuilder.nameFreeItem')); return; }
    }
    if (!poiId) return;
    setSaving(true);
    const res = await createDeal({
      poiId, title, kind,
      pct: kind === 'percent' ? +pct : undefined,
      item: kind === 'freebie' ? item.trim() : undefined,
      limitPerDay: Math.max(1, +limit || 1),
      requiredBadges: required,
      overrides,
    }, submit);
    setSaving(false);
    if (!res.ok) { toast.error(errorText(t, res.error, 'merchant.common.couldNotSave')); return; }
    toast.success(submit ? t('merchant.common.submittedForApproval') : t('merchant.dealBuilder.savedAsDraft'));
    navigate('/deals', { replace: true });
  };

  return (
    <div className="min-h-screen bg-background safe-area-top pb-[max(2.5rem,env(safe-area-inset-bottom))]">
      <div className="w-full max-w-lg mx-auto px-5">
        <header className="flex items-center gap-3 pt-5">
          <button onClick={() => navigate(-1)} className="w-11 h-11 -ml-2 flex items-center justify-center text-muted-foreground hover:text-foreground" aria-label={t('merchant.common.back')}>
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="font-display font-bold text-lg text-foreground">{t('merchant.dealBuilder.createPerk')}</h1>
        </header>

        <div className="mt-5 space-y-5">
          {/* Venue */}
          {venues.length > 1 && (
            <Field label={t('merchant.dealBuilder.venue')}>
              <div className="relative">
                <Store className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <select value={poiId} onChange={(e) => { const v = venues.find((x) => x.id === e.target.value); if (v) setVenue(v); }} className="w-full h-12 rounded-xl border border-border bg-background pl-9 pr-3 text-base text-foreground appearance-none">
                  {venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                </select>
              </div>
            </Field>
          )}

          <Field label={t('merchant.dealBuilder.titleOptional')}>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('merchant.dealBuilder.titlePlaceholder')}
              className="w-full h-12 rounded-xl border border-border bg-background px-3 text-base text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40" />
          </Field>

          {/* Kind */}
          <Field label={t('merchant.dealBuilder.perkType')}>
            <div className="grid grid-cols-2 gap-2">
              {(['percent', 'freebie'] as const).map((k) => (
                <button key={k} onClick={() => setKind(k)}
                  className={`h-11 rounded-xl text-sm font-bold border transition-colors ${kind === k ? 'border-accent bg-coral-light text-accent' : 'border-border surface-2 text-muted-foreground'}`}>
                  {k === 'percent' ? t('merchant.dealBuilder.percentDiscount') : t('merchant.dealBuilder.freeItem')}
                </button>
              ))}
            </div>
          </Field>

          {kind === 'percent' ? (
            <Field label={t('merchant.dealBuilder.discountPct')}>
              <input type="number" inputMode="numeric" value={pct} onChange={(e) => setPct(e.target.value)}
                className="w-full h-12 rounded-xl border border-border bg-background px-3 text-base text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40" />
            </Field>
          ) : (
            <Field label={t('merchant.dealBuilder.freeItem')}>
              <input value={item} onChange={(e) => setItem(e.target.value)} placeholder={t('merchant.dealBuilder.freeItemPlaceholder')}
                className="w-full h-12 rounded-xl border border-border bg-background px-3 text-base text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40" />
            </Field>
          )}

          <Field label={t('merchant.dealBuilder.limitPerDay')}>
            <input type="number" inputMode="numeric" value={limit} onChange={(e) => setLimit(e.target.value)}
              className="w-full h-12 rounded-xl border border-border bg-background px-3 text-base text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40" />
          </Field>

          {/* Required badges */}
          <Field label={t('merchant.dealBuilder.whoCanRedeem')}>
            {badgesFailed && <LoadError compact message={t('merchant.dealBuilder.badgesFailed')} onRetry={loadBadges} />}
            <div className="flex flex-wrap gap-1.5">
              {badges.map((b) => {
                const on = required.includes(b.id);
                return (
                  <button key={b.id} onClick={() => toggleRequired(b.id)}
                    className={`inline-flex items-center gap-1.5 px-3 h-11 rounded-full border text-[12px] font-semibold transition-colors ${on ? 'border-accent bg-coral-light text-accent' : 'border-border surface-2 text-muted-foreground'}`}>
                    <span>{b.icon}</span> {b.name}
                  </button>
                );
              })}
            </div>
          </Field>

          {/* Per-badge overrides */}
          <Field label={t('merchant.dealBuilder.customValue')}>
            <div className="space-y-2">
              {overrides.map((o, i) => (
                <div key={i} className="flex items-center gap-2">
                  <select value={o.badgeId} onChange={(e) => setOverride(i, { badgeId: e.target.value })}
                    className="flex-1 h-11 rounded-lg border border-border bg-background px-2 text-base text-foreground appearance-none">
                    {badges.map((b) => <option key={b.id} value={b.id}>{b.icon} {b.name}</option>)}
                  </select>
                  <select value={o.kind} onChange={(e) => setOverride(i, { kind: e.target.value as any })}
                    className="h-11 rounded-lg border border-border bg-background px-2 text-base text-foreground appearance-none">
                    <option value="percent">%</option>
                    <option value="freebie">{t('merchant.dealBuilder.free')}</option>
                  </select>
                  {o.kind === 'percent' ? (
                    <input type="number" value={o.pct ?? ''} onChange={(e) => setOverride(i, { pct: e.target.value === '' ? undefined : +e.target.value })}
                      className="w-16 h-11 rounded-lg border border-border bg-background px-2 text-base text-foreground" />
                  ) : (
                    <input value={o.item ?? ''} onChange={(e) => setOverride(i, { item: e.target.value })} placeholder={t('merchant.dealBuilder.itemPlaceholder')}
                      className="w-24 h-11 rounded-lg border border-border bg-background px-2 text-base text-foreground" />
                  )}
                  <button onClick={() => removeOverride(i)} className="w-11 h-11 flex items-center justify-center text-muted-foreground hover:text-destructive shrink-0">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
              {overrides.length < badges.length && (
                <button onClick={addOverride} className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-accent">
                  <Plus className="w-3.5 h-3.5" /> {t('merchant.dealBuilder.addOverride')}
                </button>
              )}
            </div>
          </Field>

          <div className="flex gap-2 pt-2">
            <button onClick={() => save(false)} disabled={saving || !poiId}
              className="flex-1 h-12 rounded-xl border border-border text-foreground font-semibold text-sm disabled:opacity-50">
              {t('merchant.dealBuilder.saveDraft')}
            </button>
            <button onClick={() => save(true)} disabled={saving || !poiId}
              className="flex-[2] h-12 rounded-xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : t('merchant.common.submitForApproval')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="space-y-1.5">
    <label className="text-xs font-mono-data uppercase tracking-[0.18em] text-muted-foreground">{label}</label>
    {children}
  </div>
);

export default DealBuilder;
