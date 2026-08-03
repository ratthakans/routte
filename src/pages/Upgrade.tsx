import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { ArrowLeft, Check, Loader2, Sparkles, Ticket } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { track } from '@/lib/analytics';
import { haptic } from '@/lib/haptic';
import { getTier, TIER_META, type Tier } from '@/lib/passport';
import { createCheckout, buyTripPass, isNative, TIER_FEATURES, PLAN_PRICE, TRIP_PASS, type PaidTier, type BillingPlan } from '@/lib/billing';

const ORDER: Tier[] = ['free', 'nomad', 'vip'];

const Upgrade = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [current, setCurrent] = useState<Tier>('free');
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [plan, setPlan] = useState<Exclude<BillingPlan, 'trip'>>('monthly');
  // On iOS this screen is informational only. Prices and buy actions are hidden:
  // a wall of prices behind a button that does nothing reads as incomplete under
  // guideline 2.1, and pointing people to buy on the web would breach 3.1.1. So
  // native shows what each tier includes and says nothing about where to buy.
  const native = isNative();

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { navigate('/auth'); return; }
      try { setCurrent(await getTier(user.id)); } catch { /* pending */ }
      setLoading(false);
    })();
  }, [navigate]);

  const go = async (label: string, run: () => Promise<{ url?: string; configured: boolean; error?: string }>) => {
    haptic('medium');
    // Every buy CTA is already hidden on native, so this is unreachable there —
    // it stays as a backstop. It must not promise a future purchase either:
    // saying one is "coming soon" is what told App Review the app intends to
    // sell digital goods without In-App Purchase (guideline 3.1.1).
    if (isNative()) return;
    setBusy(label);
    const res = await run();
    setBusy(null);
    if (res.url) { window.location.href = res.url; return; }
    if (!res.configured) { toast.success("Payments are being set up — you're on the Founding list."); return; }
    toast.error(res.error || 'Could not start checkout.');
  };

  const upgrade = (tier: PaidTier) => {
    track('passport_upgrade_interest', { from: current, to: tier, plan });
    return go(`${tier}:${plan}`, () => createCheckout(tier, plan));
  };

  const tripPass = () => {
    track('trip_pass_interest', { from: current });
    return go('trip', buyTripPass);
  };

  return (
    <div className="min-h-screen bg-background pb-28 md:pb-24">
      <div className="w-full max-w-2xl mx-auto md:px-8">
        <header className="flex items-center gap-3 px-5 pt-4">
          <button onClick={() => navigate(-1)} className="w-9 h-9 -ml-1 flex items-center justify-center text-muted-foreground hover:text-foreground" aria-label="Back">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <span className="text-lg font-logo text-foreground">ROUTTE</span>
            <p className="text-[10px] text-muted-foreground tracking-wider flex items-center gap-1.5 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
              {/* On device this screen is a plain description of what each tier
                  includes — no prices, no buy buttons. The wording follows: an
                  eyebrow reading "Upgrade" frames it as a storefront. */}
              <span className="text-accent font-medium">{native ? t('upgrade.planEyebrow') : 'Upgrade'}</span>
            </p>
          </div>
        </header>

        <div className="px-5 pt-4">
          <h1 className="text-2xl font-display font-bold text-foreground">{native ? t('upgrade.planTitle') : t('upgrade.title')}</h1>
          <p className="text-sm text-muted-foreground mt-1 mb-5">
            {native ? t('upgrade.planSubtitle') : t('upgrade.subtitle')}
          </p>

          {/* Trip Pass — one-time, great for a single trip */}
          {current === 'free' && !native && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              className="rounded-2xl border border-accent/40 bg-gradient-to-br from-accent/12 to-transparent p-5 mb-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-10 h-10 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center shrink-0">
                    <Ticket className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-display font-bold text-foreground">{t('upgrade.tripPassTitle')}</h3>
                    <p className="text-[11px] text-muted-foreground">{t('upgrade.tripPassDesc')}</p>
                  </div>
                </div>
                <p className="text-lg font-display font-bold text-foreground tabular-nums shrink-0">{TRIP_PASS.price}</p>
              </div>
              <button onClick={tripPass} disabled={busy === 'trip'}
                className="mt-4 w-full h-12 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-60">
                {busy === 'trip' ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Ticket className="w-4 h-4" /> Get a Trip Pass</>}
              </button>
            </motion.div>
          )}

          {/* Monthly / Annual toggle — a billing control, so web only */}
          <div className={`${native ? 'hidden' : 'flex'} items-center gap-1 p-1 rounded-full border border-border surface-2 w-fit mb-4`}>
            {(['monthly', 'annual'] as const).map((p) => (
              <button key={p} onClick={() => { haptic('light'); setPlan(p); }}
                className={`px-4 h-9 rounded-full text-[13px] font-bold transition-colors ${plan === p ? 'bg-gradient-accent text-accent-foreground' : 'text-muted-foreground'}`}>
                {p === 'monthly' ? t('upgrade.monthly') : t('upgrade.annual')}
                {p === 'annual' && <span className={`ml-1.5 text-[10px] ${plan === p ? 'opacity-90' : 'text-accent'}`}>save 2mo</span>}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-40 rounded-2xl bg-secondary/40 animate-pulse" />)}</div>
          ) : (
            <div className="space-y-3">
              {ORDER.map((tier) => {
                const meta = TIER_META[tier];
                const isCurrent = current === tier;
                const feats = TIER_FEATURES[tier];
                const featured = tier === 'nomad';
                const paid = tier !== 'free';
                const priceInfo = paid ? PLAN_PRICE[tier as PaidTier] : null;
                const priceLabel = priceInfo ? (plan === 'annual' ? priceInfo.annual : priceInfo.monthly) : 'Free';
                const busyKey = `${tier}:${plan}`;
                return (
                  <motion.div key={tier} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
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
                        {!native && <p className="text-lg font-display font-bold text-foreground tabular-nums">{priceLabel}</p>}
                        {isCurrent
                          ? <span className="text-[10px] font-mono-data uppercase tracking-wider text-accent">{t('upgrade.current')}</span>
                          : (!native && priceInfo && plan === 'annual') && <span className="text-[10px] font-mono-data uppercase tracking-wider text-accent">{priceInfo.annualNote}</span>}
                      </div>
                    </div>

                    <ul className="mt-4 space-y-1.5">
                      {feats.map((f, i) => (
                        <li key={i} className="flex items-start gap-2 text-[13px] text-foreground">
                          <Check className="w-3.5 h-3.5 text-accent mt-0.5 shrink-0" /> {f}
                        </li>
                      ))}
                    </ul>

                    {paid && !isCurrent && !native && (
                      <button onClick={() => upgrade(tier as PaidTier)} disabled={busy === busyKey}
                        className="mt-4 w-full h-12 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-60">
                        {busy === busyKey ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Sparkles className="w-4 h-4" /> {t('upgrade.cta')}</>}
                      </button>
                    )}
                  </motion.div>
                );
              })}
            </div>
          )}

          <p className="text-[11px] text-muted-foreground text-center mt-5">
            {native
              ? 'Your current plan is marked above.'
              : 'Cancel anytime. Prices in THB. Secure checkout by Stripe.'}
          </p>
        </div>
      </div>
    </div>
  );
};

export default Upgrade;
