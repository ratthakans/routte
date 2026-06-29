import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronLeft, CheckCircle2, XCircle, ExternalLink, Loader2, Inbox } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';

interface ClaimRow {
  id: string;
  poi_id: string;
  requester_id: string;
  business_name: string;
  contact_email: string;
  contact_phone: string | null;
  proof_url: string | null;
  message: string | null;
  status: 'pending' | 'approved' | 'rejected';
  admin_note: string | null;
  created_at: string;
  poi_name?: string;
  poi_city?: string;
}

const TABS: Array<{ id: ClaimRow['status']; label: string }> = [
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
];

const AdminClaims = () => {
  const navigate = useNavigate();
  const [tab, setTab] = useState<ClaimRow['status']>('pending');
  const [rows, setRows] = useState<ClaimRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('poi_claims')
      .select('*')
      .eq('status', tab)
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) { toast.error(error.message); setLoading(false); return; }
    const claims = (data || []) as ClaimRow[];
    const ids = Array.from(new Set(claims.map((c) => c.poi_id)));
    if (ids.length) {
      const { data: pois } = await supabase.from('pois').select('id,name,city').in('id', ids);
      const map = new Map((pois || []).map((p: any) => [p.id, p]));
      claims.forEach((c) => {
        const p = map.get(c.poi_id);
        if (p) { c.poi_name = p.name; c.poi_city = p.city; }
      });
    }
    setRows(claims);
    setLoading(false);
  };

  useEffect(() => { load(); }, [tab]);

  const decide = async (c: ClaimRow, action: 'approve' | 'reject') => {
    setBusyId(c.id);
    const note = notes[c.id] || null;
    const fn = action === 'approve' ? 'approve_poi_claim' : 'reject_poi_claim';
    const { data, error } = await supabase.rpc(fn, { _claim_id: c.id, _note: note });
    setBusyId(null);
    if (error) { toast.error(error.message); return; }
    const res = data as any;
    if (res?.error) { toast.error(res.error); return; }
    toast.success(action === 'approve' ? 'Claim approved · POI now claimed & verified' : 'Claim rejected');
    load();
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-5xl mx-auto px-5 py-6">
        <button onClick={() => navigate('/admin')} className="inline-flex items-center gap-1 text-[11px] font-mono-data uppercase tracking-[0.18em] text-muted-foreground hover:text-accent mb-4">
          <ChevronLeft className="w-3.5 h-3.5" /> Admin
        </button>

        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mb-6">
          <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent mb-1">Moderation</p>
          <h1 className="font-display font-bold text-3xl text-foreground">POI Claims</h1>
          <p className="text-sm text-muted-foreground mt-1">Review and approve business ownership requests.</p>
        </motion.div>

        <div className="flex gap-1 mb-4 border-b hairline">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`relative px-4 py-2 text-xs font-mono-data uppercase tracking-[0.18em] ${tab === t.id ? 'text-accent' : 'text-muted-foreground hover:text-foreground'}`}
            >
              {t.label}
              {tab === t.id && <motion.span layoutId="claims-tab" className="absolute inset-x-0 -bottom-px h-0.5 bg-accent" />}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="text-center py-12 text-muted-foreground"><Loader2 className="w-5 h-5 animate-spin inline mr-2" /> Loading…</div>
        ) : rows.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground">
            <Inbox className="w-10 h-10 mx-auto mb-3 opacity-50" />
            <p className="text-sm">No {tab} claims.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {rows.map((c) => (
              <div key={c.id} className="surface-1 border hairline rounded-xl p-5">
                <div className="flex items-start justify-between gap-4 mb-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-display font-bold text-lg text-foreground truncate">{c.business_name}</h3>
                      <Badge variant={c.status === 'pending' ? 'secondary' : c.status === 'approved' ? 'default' : 'destructive'} className="text-[9px] uppercase">{c.status}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      Claiming: <button onClick={() => navigate(`/admin/poi/${c.poi_id}`)} className="text-accent hover:underline">{c.poi_name || c.poi_id}</button>
                      {c.poi_city && <> · {c.poi_city}</>}
                    </p>
                  </div>
                  <span className="text-[10px] font-mono-data text-muted-foreground shrink-0">{new Date(c.created_at).toLocaleString()}</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs mb-3">
                  <div><span className="text-muted-foreground">Email:</span> <span className="text-foreground">{c.contact_email}</span></div>
                  {c.contact_phone && <div><span className="text-muted-foreground">Phone:</span> <span className="text-foreground">{c.contact_phone}</span></div>}
                  {c.proof_url && (
                    <div className="md:col-span-2">
                      <span className="text-muted-foreground">Proof:</span>{' '}
                      <a href={c.proof_url} target="_blank" rel="noreferrer" className="text-accent hover:underline inline-flex items-center gap-1 break-all">{c.proof_url} <ExternalLink className="w-3 h-3" /></a>
                    </div>
                  )}
                  {c.message && <div className="md:col-span-2"><span className="text-muted-foreground">Message:</span> <span className="text-foreground/90">{c.message}</span></div>}
                  {c.admin_note && <div className="md:col-span-2"><span className="text-muted-foreground">Admin note:</span> <span className="text-foreground/90">{c.admin_note}</span></div>}
                </div>

                {c.status === 'pending' && (
                  <div className="space-y-2 pt-3 border-t hairline">
                    <Textarea
                      rows={2}
                      placeholder="Optional note to record with the decision…"
                      value={notes[c.id] || ''}
                      onChange={(e) => setNotes({ ...notes, [c.id]: e.target.value })}
                    />
                    <div className="flex gap-2 justify-end">
                      <Button size="sm" variant="outline" onClick={() => decide(c, 'reject')} disabled={busyId === c.id}>
                        <XCircle className="w-4 h-4 mr-1" /> Reject
                      </Button>
                      <Button size="sm" onClick={() => decide(c, 'approve')} disabled={busyId === c.id}>
                        {busyId === c.id ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <CheckCircle2 className="w-4 h-4 mr-1" />}
                        Approve
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminClaims;
