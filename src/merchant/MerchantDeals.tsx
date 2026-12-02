import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Plus, Loader2, Trash2, Send, ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { getMyDeals, submitDeal, deleteDeal, type MyDeal } from '@/lib/merchant';
import MerchantNav from './MerchantNav';
import { errorText } from './errors';
import { useOnResume } from './useOnResume';
import LoadError from './LoadError';

const STATUS_STYLE: Record<string, string> = {
  draft: 'text-muted-foreground bg-secondary',
  pending: 'text-amber-400 bg-amber-500/10',
  published: 'text-emerald-400 bg-emerald-500/10',
  paused: 'text-sky-400 bg-sky-500/10',
  rejected: 'text-destructive bg-destructive/10',
};

const MerchantDeals = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [deals, setDeals] = useState<MyDeal[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { navigate('/login', { replace: true }); return; }
    try {
      setDeals(await getMyDeals(user.id));
      setFailed(false);
    } catch {
      // Not "No perks yet": that would invite a duplicate of one that exists.
      setFailed(true);
    }
    setLoading(false);
  }, [navigate]);

  useEffect(() => { load(); }, [load]);
  useOnResume(load);

  const doSubmit = async (id: string) => {
    setBusy(id);
    const res = await submitDeal(id);
    setBusy(null);
    if (!res.ok) { toast.error(errorText(t, res.error, 'merchant.common.failed')); return; }
    toast.success(t('merchant.common.submittedForApproval')); load();
  };

  const doDelete = async (id: string) => {
    // One tap next to Submit was enough to wipe a live perk — and its history
    // with it. Make staff say so.
    if (!window.confirm(t('merchant.deals.deleteConfirm', { defaultValue: 'Delete this perk? This cannot be undone.' }))) return;
    setBusy(id);
    const res = await deleteDeal(id);
    setBusy(null);
    // not_deleted: the server kept it (e.g. it was already sent for approval).
    if (!res.ok) {
      toast.error(res.error === 'not_deleted' ? t('merchant.deals.deleteRefused') : errorText(t, res.error, 'merchant.common.failed'));
      load(); return;
    }
    toast.success(t('merchant.deals.deleted')); load();
  };

  return (
    <div className="min-h-screen bg-background safe-area-top pb-[calc(6rem+env(safe-area-inset-bottom))]">
      <div className="w-full max-w-[480px] mx-auto px-5">
        <header className="flex items-center justify-between pt-5">
          {/* Perks now live under My Place, so this screen needs its own way back. */}
          <div className="flex items-center gap-2">
            <button onClick={() => navigate('/place')} aria-label={t('merchant.common.back')} className="w-11 h-11 -ml-2 rounded-full flex items-center justify-center hover:bg-secondary/60">
              <ArrowLeft className="w-5 h-5 text-foreground" />
            </button>
            <h1 className="font-display font-bold text-lg text-foreground">{t('merchant.deals.myPerks')}</h1>
          </div>
          <button onClick={() => navigate('/deals/new')} className="inline-flex items-center gap-1.5 px-4 h-11 rounded-full bg-gradient-accent text-accent-foreground font-bold text-sm">
            <Plus className="w-4 h-4" /> {t('merchant.common.new')}
          </button>
        </header>

        <div className="mt-5">
          {loading ? (
            <div className="text-center py-12 text-muted-foreground"><Loader2 className="w-5 h-5 animate-spin inline" /></div>
          ) : failed ? (
            <LoadError message={t('merchant.deals.loadFailed')} onRetry={() => { setLoading(true); load(); }} />
          ) : deals.length === 0 ? (
            <div className="text-center py-14 rounded-2xl border border-dashed border-border">
              <p className="text-sm text-muted-foreground mb-3">{t('merchant.deals.noPerksYet')}</p>
              <button onClick={() => navigate('/deals/new')} className="px-4 py-2 rounded-full bg-gradient-accent text-accent-foreground text-sm font-bold">{t('merchant.deals.createFirstPerk')}</button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {deals.map((d) => (
                <div key={d.id} className="rounded-2xl border border-border bg-card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-display font-bold text-foreground truncate">{d.title || t('merchant.common.memberPerk')}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{d.venue}</p>
                    </div>
                    <span className={`text-xs font-mono-data uppercase tracking-wider px-2 py-1 rounded-full shrink-0 ${STATUS_STYLE[d.status] || 'text-muted-foreground bg-secondary'}`}>{t('merchant.status.' + d.status, d.status)}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                    <span className="px-2.5 py-1 rounded-full bg-coral-light text-accent text-xs font-bold">{d.value_desc}</span>
                    {d.required > 0 && <span className="text-xs text-muted-foreground">{t('merchant.deals.badgesRequired', { count: d.required })}</span>}
                    {d.overrides.map((o, i) => (
                      <span key={i} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full surface-2 border border-border text-xs text-muted-foreground">
                        <span>{o.icon}</span> {o.value_desc}
                      </span>
                    ))}
                  </div>

                  {d.status === 'rejected' && d.admin_note && (
                    <p className="text-xs text-destructive mt-2">{t('merchant.deals.rejectedNote', { note: d.admin_note })}</p>
                  )}

                  {(d.status === 'draft' || d.status === 'rejected') && (
                    <div className="flex gap-2 mt-3 pt-3 border-t border-border/50">
                      <button onClick={() => doDelete(d.id)} disabled={busy === d.id}
                        className="inline-flex items-center gap-1.5 px-3 h-11 rounded-lg border border-border text-[12px] text-muted-foreground hover:text-destructive disabled:opacity-50">
                        <Trash2 className="w-3.5 h-3.5" /> {t('merchant.deals.delete')}
                      </button>
                      <button onClick={() => doSubmit(d.id)} disabled={busy === d.id}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 h-11 rounded-lg bg-gradient-accent text-accent-foreground text-[12px] font-bold disabled:opacity-60">
                        {busy === d.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <><Send className="w-3.5 h-3.5" /> {t('merchant.common.submitForApproval')}</>}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <MerchantNav />
    </div>
  );
};

export default MerchantDeals;
