import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Check, Loader2, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { track } from '@/lib/analytics';
import { haptic } from '@/lib/haptic';
import { getTier, TIER_META, type Tier } from '@/lib/passport';
import { createCheckout, isNative, TIER_FEATURES, type PaidTier } from '@/lib/billing';

const ORDER: Tier[] = ['free', 'nomad', 'vip'];

const Upgrade = () => {
  const navigate = useNavigate();
  const [current, setCurrent] = useState<Tier>('free');
  const [busy, setBusy] = useState<PaidTier | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { navigate('/auth'); return; }
      try { setCurrent(await getTier(user.id)); } catch { /* pending */ }
      setLoading(false);
    })();
  }, [navigate]);

  const upgrade = async (tier: PaidTier) => {
    haptic('medium');
    track('passport_upgrade_interest', { from: current, to: tier });
    if (isNative()) {
      toast('In-app purchase is coming to the app soon.');
      return;
    }
    setBusy(tier);
    const res = await createCheckout(tier);
    setBusy(null);
    if (res.url) { window.location.href = res.url; return; }
    if (!res.configured) { toast.success("Payments are being set up — you're on the Founding list."); return; }
    toast.error(res.error || 'Could not start checkout.');
  };

  return (
    <div className="min-h-screen bg-background pb-28 md:pb-10">
      <div className="w-full max-w-2xl mx-auto md:px-8">
        <header className="flex items-center gap-3 px-5 pt-4">
          <button onClick={() => navigate(-1)} className="w-9 h-9 -ml-1 flex items-center justify-center text-muted-foreground hover:text-foreground" aria-label="Back">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <span className="text-lg font-logo text-foreground">ROUTTE</span>
            <p className="text-[10px] text-muted-foreground tracking-wider flex items-center gap-1.5 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
              <span className="text-accent font-medium">Upgrade</span>
            </p>
          </div>
        </header>

        <div className="px-5 pt-4">
          <h1 className="text-2xl font-display font-bold text-foreground">Choose your Routte</h1>
          <p className="text-sm text-muted-foreground mt-1 mb-5">
            Unlock unlimited routes, the full perk network, and more.
          </p>

          {loading ? (
            <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-40 rounded-2xl bg-secondary/40 animate-pulse" />)}</div>
          ) : (
            <div className="space-y-3">
              {ORDER.map((t) => {
                const meta = TIER_META[t];
                const isCurrent = current === t;
                const feats = TIER_FEATURES[t];
                const featured = t === 'nomad';
                return (
                  <motion.div key={t} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                    className={`rounded-2xl border p-5 ${featured ? 'border-accent/50 bg-gradient-to-br from-accent/10 to-transparent' : 'border-border bg-card'}`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-2xl">{meta.icon}</span>
                        <div>
                          <h3 className="text-base font-display font-bold text-foreground">{meta.name}</h3>
                          <p className="text-[11px] text-muted-foreground italic">“{meta.blurb}”</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-display font-bold text-foreground tabular-nums">{meta.price || 'Free'}</p>
                        {isCurrent && <span className="text-[10px] font-mono-data uppercase tracking-wider text-accent">Current</span>}
                      </div>
                    </div>

                    <ul className="mt-4 space-y-1.5">
                      {feats.map((f, i) => (
                        <li key={i} className="flex items-start gap-2 text-[13px] text-foreground">
                          <Check className="w-3.5 h-3.5 text-accent mt-0.5 shrink-0" /> {f}
                        </li>
                      ))}
                    </ul>

                    {t !== 'free' && !isCurrent && (
                      <button onClick={() => upgrade(t as PaidTier)} disabled={busy === t}
                        className="mt-4 w-full h-12 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-60">
                        {busy === t ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Sparkles className="w-4 h-4" /> Upgrade to {meta.name}</>}
                      </button>
                    )}
                  </motion.div>
                );
              })}
            </div>
          )}

          <p className="text-[11px] text-muted-foreground text-center mt-5">
            Cancel anytime. Prices in THB. {isNative() ? 'Purchases are handled by the App Store / Google Play.' : 'Secure checkout by Stripe.'}
          </p>
        </div>
      </div>
    </div>
  );
};

export default Upgrade;
