import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronLeft, CheckCircle2, Loader2, AlertCircle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuthSession } from '@/hooks/useAuthSession';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import BoostPoiSheet, { type BoostTier } from '@/components/BoostPoiSheet';
import { createPoiCheckout } from '@/lib/merchant';
import { openCheckout } from '@/lib/openExternal';

interface Poi {
  id: string;
  name: string;
  city: string;
  type: string;
  verified: boolean;
  claimed_by: string | null;
  photo_url: string | null;
}

interface Claim {
  id: string;
  status: 'pending' | 'approved' | 'rejected';
  admin_note: string | null;
  created_at: string;
}

const ClaimPoi = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { session, loading: authLoading } = useAuthSession();

  const [poi, setPoi] = useState<Poi | null>(null);
  const [existing, setExisting] = useState<Claim | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showBoost, setShowBoost] = useState(false);

  // Same flow as MerchantMore.promote — the sheet delegates tier choice to us.
  const promote = async (tier: BoostTier) => {
    if (tier === 'free' || !id) { setShowBoost(false); return; }
    const res = await createPoiCheckout(id, tier === 'featured' ? 'premium' : 'pro');
    // See Events.promote — on device this must not take the app's own webview.
    if (res.url) { await openCheckout(res.url, () => setShowBoost(false)); return; }
    if (!res.configured) { toast('Payments are being set up — you’re on the list.'); setShowBoost(false); return; }
    toast.error(res.error || 'Could not start checkout.');
  };
  const [form, setForm] = useState({
    business_name: '',
    contact_email: '',
    contact_phone: '',
    proof_url: '',
    message: '',
  });

  useEffect(() => {
    if (!id) return;
    (async () => {
      const { data: p } = await supabase
        .from('pois')
        .select('id,name,city,type,verified,claimed_by,photo_url')
        .eq('id', id)
        .maybeSingle();
      if (p) setPoi(p as Poi);

      if (session?.user) {
        const { data: c } = await supabase
          .from('poi_claims')
          .select('id,status,admin_note,created_at')
          .eq('poi_id', id)
          .eq('requester_id', session.user.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (c) setExisting(c as Claim);
        setForm((f) => ({ ...f, contact_email: f.contact_email || session.user.email || '' }));
      }
      setLoading(false);
    })();
  }, [id, session?.user?.id]);

  const submit = async () => {
    if (!session?.user || !id) return;
    if (!form.business_name || !form.contact_email) {
      toast.error('Business name and email are required');
      return;
    }
    setSubmitting(true);
    const { error } = await supabase.from('poi_claims').insert({
      poi_id: id,
      requester_id: session.user.id,
      business_name: form.business_name,
      contact_email: form.contact_email,
      contact_phone: form.contact_phone || null,
      proof_url: form.proof_url || null,
      message: form.message || null,
    });
    setSubmitting(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Claim submitted — we will review within 48h');
    setShowBoost(true);
    const { data: c } = await supabase
      .from('poi_claims')
      .select('id,status,admin_note,created_at')
      .eq('poi_id', id)
      .eq('requester_id', session.user.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (c) setExisting(c as Claim);
  };

  if (loading || authLoading) return <div className="p-8 text-center text-muted-foreground">Loading…</div>;
  if (!session) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <div className="text-center max-w-sm">
          <p className="text-foreground mb-4">Sign in to claim a business listing.</p>
          <Link to="/auth" className="text-accent underline">Go to sign in</Link>
        </div>
      </div>
    );
  }
  if (!poi) return (
    <div className="p-8 text-center">
      <p className="text-destructive">POI not found.</p>
      <button onClick={() => navigate(-1)} className="text-accent text-sm mt-3">Back</button>
    </div>
  );

  const alreadyClaimed = !!poi.claimed_by;
  const pending = existing?.status === 'pending';

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-2xl mx-auto px-5 py-6">
        <button onClick={() => navigate(-1)} className="inline-flex items-center gap-1 text-[11px] font-mono-data uppercase tracking-[0.18em] text-muted-foreground hover:text-accent mb-4">
          <ChevronLeft className="w-3.5 h-3.5" /> Back
        </button>

        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex items-start gap-4 mb-6">
          {poi.photo_url && <img src={poi.photo_url} className="w-20 h-20 rounded-xl object-cover border hairline" alt="" />}
          <div className="flex-1">
            <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent mb-1">Claim this listing</p>
            <h1 className="font-display font-bold text-2xl text-foreground leading-tight">{poi.name}</h1>
            <p className="text-sm text-muted-foreground mt-1">{poi.city} · <span className="capitalize">{poi.type}</span></p>
          </div>
        </motion.div>

        {alreadyClaimed && (
          <div className="surface-2 border hairline rounded-xl p-4 mb-5 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-500 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-foreground">This listing is already claimed.</p>
              <p className="text-xs text-muted-foreground mt-1">If you believe this is an error, you can still submit a claim and our team will review it.</p>
            </div>
          </div>
        )}

        {existing && (
          <div className={`border rounded-xl p-4 mb-5 ${existing.status === 'approved' ? 'border-emerald-500/40 bg-emerald-500/5' : existing.status === 'rejected' ? 'border-destructive/40 bg-destructive/5' : 'border-accent/40 bg-accent/5'}`}>
            <p className="text-xs font-mono-data uppercase tracking-[0.18em] mb-1">Your last claim · {existing.status}</p>
            <p className="text-sm text-foreground/80">
              Submitted {new Date(existing.created_at).toLocaleDateString()}
              {existing.admin_note && <> · Note: {existing.admin_note}</>}
            </p>
          </div>
        )}

        <div className="surface-1 border hairline rounded-xl p-5 space-y-4">
          <div>
            <label className="text-[10px] font-mono-data uppercase tracking-[0.18em] text-muted-foreground">Business name *</label>
            <Input value={form.business_name} onChange={(e) => setForm({ ...form, business_name: e.target.value })} className="mt-1" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] font-mono-data uppercase tracking-[0.18em] text-muted-foreground">Contact email *</label>
              <Input type="email" value={form.contact_email} onChange={(e) => setForm({ ...form, contact_email: e.target.value })} className="mt-1" />
            </div>
            <div>
              <label className="text-[10px] font-mono-data uppercase tracking-[0.18em] text-muted-foreground">Contact phone</label>
              <Input value={form.contact_phone} onChange={(e) => setForm({ ...form, contact_phone: e.target.value })} className="mt-1" />
            </div>
          </div>
          <div>
            <label className="text-[10px] font-mono-data uppercase tracking-[0.18em] text-muted-foreground">Proof URL (website, social, registration)</label>
            <Input value={form.proof_url} onChange={(e) => setForm({ ...form, proof_url: e.target.value })} placeholder="https://…" className="mt-1" />
          </div>
          <div>
            <label className="text-[10px] font-mono-data uppercase tracking-[0.18em] text-muted-foreground">Message to admin</label>
            <Textarea rows={4} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="Tell us why you can verify ownership…" className="mt-1" />
          </div>

          <div className="flex items-start gap-2 text-[11px] text-muted-foreground">
            <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            <span>Submitting a false claim may result in account suspension.</span>
          </div>

          <Button onClick={submit} disabled={submitting || pending} className="w-full">
            {submitting ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Submitting…</> : pending ? 'Claim pending review' : 'Submit claim'}
          </Button>
        </div>
      </div>
      <BoostPoiSheet open={showBoost} onClose={() => setShowBoost(false)} onChoose={promote} />
    </div>
  );
};

export default ClaimPoi;
