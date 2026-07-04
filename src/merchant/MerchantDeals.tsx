import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, Loader2, Trash2, Send } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { getMyDeals, submitDeal, deleteDeal, type MyDeal } from '@/lib/merchant';

const STATUS_STYLE: Record<string, string> = {
  draft: 'text-muted-foreground bg-secondary',
  pending: 'text-amber-400 bg-amber-500/10',
  published: 'text-emerald-400 bg-emerald-500/10',
  paused: 'text-sky-400 bg-sky-500/10',
  rejected: 'text-destructive bg-destructive/10',
};

const MerchantDeals = () => {
  const navigate = useNavigate();
  const [deals, setDeals] = useState<MyDeal[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { navigate('/login', { replace: true }); return; }
    setDeals(await getMyDeals(user.id));
    setLoading(false);
  }, [navigate]);

  useEffect(() => { load(); }, [load]);

  const doSubmit = async (id: string) => {
    setBusy(id);
    const res = await submitDeal(id);
    setBusy(null);
    if (!res.ok) { toast.error(res.error || 'Failed'); return; }
    toast.success('Submitted for approval'); load();
  };

  const doDelete = async (id: string) => {
    setBusy(id);
    const res = await deleteDeal(id);
    setBusy(null);
    if (!res.ok) { toast.error(res.error || 'Failed'); return; }
    toast.success('Deleted'); load();
  };

  return (
    <div className="min-h-screen bg-background pb-10">
      <div className="w-full max-w-lg mx-auto px-5">
        <header className="flex items-center justify-between pt-5">
          <div className="flex items-center gap-3">
            <button onClick={() => navigate('/')} className="w-9 h-9 -ml-1 flex items-center justify-center text-muted-foreground hover:text-foreground" aria-label="Back">
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="font-display font-bold text-lg text-foreground">My perks</h1>
          </div>
          <button onClick={() => navigate('/deals/new')} className="inline-flex items-center gap-1.5 px-4 h-10 rounded-full bg-gradient-accent text-accent-foreground font-bold text-sm">
            <Plus className="w-4 h-4" /> New
          </button>
        </header>

        <div className="mt-5">
          {loading ? (
            <div className="text-center py-12 text-muted-foreground"><Loader2 className="w-5 h-5 animate-spin inline" /></div>
          ) : deals.length === 0 ? (
            <div className="text-center py-14 rounded-2xl border border-dashed border-border">
              <p className="text-sm text-muted-foreground mb-3">No perks yet.</p>
              <button onClick={() => navigate('/deals/new')} className="px-4 py-2 rounded-full bg-gradient-accent text-accent-foreground text-sm font-bold">Create your first perk</button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {deals.map((d) => (
                <div key={d.id} className="rounded-2xl border border-border bg-card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-display font-bold text-foreground truncate">{d.title || 'Member perk'}</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">{d.venue}</p>
                    </div>
                    <span className={`text-[10px] font-mono-data uppercase tracking-wider px-2 py-1 rounded-full shrink-0 ${STATUS_STYLE[d.status] || 'text-muted-foreground bg-secondary'}`}>{d.status}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                    <span className="px-2.5 py-1 rounded-full bg-coral-light text-accent text-[11px] font-bold">{d.value_desc}</span>
                    {d.required > 0 && <span className="text-[10px] text-muted-foreground">· {d.required} badge{d.required > 1 ? 's' : ''} required</span>}
                    {d.overrides.map((o, i) => (
                      <span key={i} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full surface-2 border border-border text-[10px] text-muted-foreground">
                        <span>{o.icon}</span> {o.value_desc}
                      </span>
                    ))}
                  </div>

                  {d.status === 'rejected' && d.admin_note && (
                    <p className="text-[11px] text-destructive mt-2">Rejected: {d.admin_note}</p>
                  )}

                  {(d.status === 'draft' || d.status === 'rejected') && (
                    <div className="flex gap-2 mt-3 pt-3 border-t border-border/50">
                      <button onClick={() => doDelete(d.id)} disabled={busy === d.id}
                        className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg border border-border text-[12px] text-muted-foreground hover:text-destructive disabled:opacity-50">
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </button>
                      <button onClick={() => doSubmit(d.id)} disabled={busy === d.id}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-lg bg-gradient-accent text-accent-foreground text-[12px] font-bold disabled:opacity-60">
                        {busy === d.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <><Send className="w-3.5 h-3.5" /> Submit for approval</>}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default MerchantDeals;
