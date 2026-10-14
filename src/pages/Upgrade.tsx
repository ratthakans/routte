import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { ArrowLeft, Check, Loader2, Sparkles, Ticket } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { track, reportError } from '@/lib/analytics';
import { haptic } from '@/lib/haptic';
import { getTier, TIER_META, type Tier } from '@/lib/passport';
import { createCheckout, buyTripPass, isNative, TIER_FEATURES, PLAN_PRICE, TRIP_PASS, type PaidTier, type BillingPlan } from '@/lib/billing';
import { iapAvailable, initIap, getPlans, buy as buyIap, restore as restoreIap, withTimeout, type IapPlan } from '@/lib/iap';

const ORDER: Tier[] = ['free', 'pro'];

const Upgrade = () => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [current, setCurrent] = useState<Tier>('free');
  // Pro given with a Routte 100 invitation (not bought): its end date, or null.
  const [grantedUntil, setGrantedUntil] = useState<Date | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // Who bills the current plan: only an App Store subscription can be managed
  // from here (Apple's settings); a Stripe one is handled through support.
  const [provider, setProvider] = useState<string | null>(null);
  const [plan, setPlan] = useState<Exclude<BillingPlan, 'trip'>>('monthly');
  const native = isNative();
  // On device the tiers are sold through Apple. Guideline 3.1.1 leaves no other
  // option: the app grants these tiers, so it has to sell them here too. Prices
  // come from StoreKit rather than PLAN_PRICE — Apple owns the number, the
  // currency and the formatting, and they differ per storefront.
  const [iapPlans, setIapPlans] = useState<IapPlan[] | null>(null);
  const iapOn = native && iapAvailable();
  // Until the offerings load there is nothing truthful to show, so the buy UI
  // stays hidden rather than flashing a price we cannot honour.
  const showPrices = !native || (iapOn && !!iapPlans?.length);

  useEffect(() => {
    (async () => {
      // The last unbounded await on this screen, and the one that hurt: it runs
      // before anything else, so when it hung the effect stopped here — no
      // prices, no error, no telemetry, and a footer that reads exactly like a
      // working storefront with nothing on the shelves.
      let user;
      try {
        user = (await withTimeout(supabase.auth.getUser(), 10_000)).data.user;
      } catch (e) {
        // Without a user id a purchase cannot be tied to the account, so there
        // is nothing safe to sell. Land on the "unavailable" copy, not silence.
        reportError('upgrade.get_user_failed', e);
        setIapPlans([]);
        return;
      }
      if (!user) { navigate('/auth'); return; }
      // Which tier is marked "current" is the only thing on this screen that
      // waits on the network, and it is decoration: every card's title, blurb
      // and feature list is a constant. It used to gate the whole list behind a
      // skeleton, so one slow query — a token refresh on a cold app, say — left
      // members staring at three grey boxes on the screen that takes the money.
      // Bounded and reported, because a hang here must not be invisible.
      try {
        setCurrent(await withTimeout(getTier(user.id), 10_000));
      } catch (e) {
        reportError('upgrade.tier_lookup_failed', e);
      }
      (supabase as any).from('user_subscriptions').select('provider,expires_at').eq('user_id', user.id).maybeSingle()
        .then(({ data }: { data: { provider: string | null; expires_at: string | null } | null }) => {
          setProvider(data?.provider ?? null);
          if (data?.provider === 'routte100' && data.expires_at && new Date(data.expires_at) > new Date()) setGrantedUntil(new Date(data.expires_at));
        }, () => { /* decoration only */ });

      if (!iapAvailable()) return;
      // Tie the purchase to the account, not the handset, so it survives a new
      // phone. Bounded, because StoreKit can hang rather than fail: a timeout
      // turns silence into a reportable error instead of a permanent spinner.
      try {
        // Generous, because each step inside now carries its own clock: this is
        // only the backstop for a hang no inner stage covers. A tight bound here
        // fired first and reported nothing but "timed out", six times over.
        const plans = await withTimeout(
          (async () => { await initIap(user.id); return getPlans(); })(),
          45_000,
        );
        setIapPlans(plans);
        // A misconfigured storefront fails silently and looks exactly like
        // the build App Review already rejected: no prices, no buttons. Say
        // so out loud, or the next rejection arrives with no clue attached.
        if (!plans.length) {
          reportError('iap.no_offerings', 'RevenueCat returned no packages', {
            hint: 'offering not marked current, products not Ready to Submit, or the entitlement id is not "pro"',
          });
        }
      } catch (e) {
        setIapPlans([]);
        reportError('iap.init_failed', e);
      }
    })();
  }, [navigate]);

  /** The Apple package for a tier at the selected billing period. */
  const planFor = (tier: PaidTier): IapPlan | undefined =>
    iapPlans?.find((p) => p.tier === tier && p.period === plan);

  /** The Trip Pass package, when the App Store is offering one. */
  const tripPlan = iapPlans?.find((p) => p.tier === 'trip');

  // Apple credits the purchase, then RevenueCat's webhook writes the tier. That
  // round trip is not instant: StoreKit has already said the entitlement is
  // active, so show Pro now (buy buttons gone — no second purchase) and keep
  // re-reading until the server agrees. Never step back to Free meanwhile.
  const pollRef = useRef(0);
  useEffect(() => () => { pollRef.current++; }, []);
  const afterPurchase = async () => {
    setCurrent('pro');
    setProvider((p) => p ?? 'apple');
    const run = ++pollRef.current;
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    for (let i = 0; i < 20 && pollRef.current === run; i++) {
      try { if ((await getTier(user.id)) === 'pro') return; } catch { /* keep waiting */ }
      await new Promise((r) => setTimeout(r, 3000));
    }
  };

  const buyNative = async (label: string, p: IapPlan | undefined) => {
    if (!p) return;
    haptic('medium');
    setBusy(label);
    const res = await buyIap(p);
    setBusy(null);
    // A purchase that fails used to leave a toast and nothing else — no row
    // anywhere, so "I tapped it and nothing happened" could not be told apart
    // from a store that never answered. Both are recorded now, cancellation
    // included: a cancel the member did not make is the signature of a payment
    // sheet that never appeared.
    if (res.cancelled) {
      reportError('iap.purchase_cancelled', 'store reported user cancellation', {
        product: p.pkg.product?.identifier ?? null, tier: p.tier, period: p.period,
      });
      return;
    }
    if (!res.ok) {
      reportError('iap.purchase_failed', res.error ?? 'unknown', {
        product: p.pkg.product?.identifier ?? null, tier: p.tier, period: p.period,
      });
      toast.error(res.error || 'Purchase failed.');
      return;
    }
    void afterPurchase();
    toast.success(t('upgrade.purchaseDone'));
  };

  const restore = async () => {
    haptic('light');
    setBusy('restore');
    const res = await restoreIap();
    setBusy(null);
    if (!res.ok) { toast(res.error || t('upgrade.restoreNone')); return; }
    void afterPurchase();
    toast.success(t('upgrade.restoreDone'));
  };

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
    if (!res.configured) { toast.success(t('upgrade.paymentsSettingUp')); return; }
    reportError('checkout.start_failed', res.error ?? 'no url', { label });
    toast.error(t('upgrade.checkoutFailed'));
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
    <div className="min-h-screen bg-background pb-[calc(7.5rem+env(safe-area-inset-bottom))] md:pb-24">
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
              <span className="text-accent font-medium">{native ? t('upgrade.planEyebrow') : t('upgrade.headerLabel')}</span>
            </p>
          </div>
        </header>

        <div className="px-5 pt-4">
          <h1 className="text-2xl font-display font-bold text-foreground">{native ? t('upgrade.planTitle') : t('upgrade.title')}</h1>
          <p className="text-sm text-muted-foreground mt-1 mb-5">
            {native ? t('upgrade.planSubtitle') : t('upgrade.subtitle')}
          </p>

          {/* Trip Pass — one-time, great for a single trip. On device it appears
              only when the App Store is actually selling it: a card quoting ฿199
              above a button that cannot fire is worse than no card, and it is
              the kind of dead end App Review opens a rejection for. */}
          {current === 'free' && showPrices && (!iapOn || !!tripPlan) && (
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
                <p className="text-lg font-display font-bold text-foreground tabular-nums shrink-0">
                  {iapOn ? tripPlan!.price : TRIP_PASS.price}
                </p>
              </div>
              <button
                onClick={iapOn ? () => buyNative('trip', tripPlan) : tripPass}
                disabled={busy === 'trip'}
                className="mt-4 w-full h-12 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-60">
                {busy === 'trip' ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Ticket className="w-4 h-4" /> {t('upgrade.tripPassCta')}</>}
              </button>
            </motion.div>
          )}

          {/* Monthly / Annual toggle — shown wherever a purchase can be made */}
          <div className={`${showPrices ? 'flex' : 'hidden'} items-center gap-1 p-1 rounded-full border border-border surface-2 w-fit mb-4`}>
            {(['monthly', 'annual'] as const).map((p) => (
              <button key={p} onClick={() => { haptic('light'); setPlan(p); }}
                className={`px-4 h-9 rounded-full text-[13px] font-bold transition-colors ${plan === p ? 'bg-gradient-accent text-accent-foreground' : 'text-muted-foreground'}`}>
                {p === 'monthly' ? t('upgrade.monthly') : t('upgrade.annual')}
                {p === 'annual' && <span className={`ml-1.5 text-[10px] ${plan === p ? 'opacity-90' : 'text-accent'}`}>{t('upgrade.saveTwoMonths')}</span>}
              </button>
            ))}
          </div>

          {/* A Routte 100 invitation carries Pro — say so, and when it ends, so
              nobody goes looking for a subscription they never took out. */}
          {grantedUntil && current === 'pro' && (
            <div className="mb-3 rounded-2xl border border-accent/40 bg-accent/10 px-4 py-3">
              <p className="text-sm font-bold text-foreground">{t('upgrade.r100Title')}</p>
              <p className="text-[12px] text-muted-foreground mt-0.5">
                {t('upgrade.r100Body', { date: new Date(grantedUntil.getTime() - 1).toLocaleDateString(i18n.language === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'long', timeZone: 'Asia/Bangkok' }) })}
              </p>
            </div>
          )}

          {/* Rendered unconditionally: there is no state of the network in which
              "what each plan includes" is unknown. */}
          <div className="space-y-3">
            {ORDER.map((tier) => {
                const meta = TIER_META[tier];
                const isCurrent = current === tier;
                const feats = TIER_FEATURES[tier];
                const featured = tier === 'pro';
                const paid = tier !== 'free';
                const priceInfo = paid ? PLAN_PRICE[tier as PaidTier] : null;
                const applePlan = paid && iapOn ? planFor(tier as PaidTier) : undefined;
                // Apple's storefront price wins on device — PLAN_PRICE is Thai
                // baht and would be a lie to anyone buying from elsewhere.
                const priceLabel = iapOn
                  ? (applePlan?.price ?? '—')
                  : priceInfo
                    ? (plan === 'annual' ? priceInfo.annual : priceInfo.monthly)
                        .replace('/mo', t('upgrade.perMonthShort')).replace('/yr', t('upgrade.perYearShort'))
                    : t('upgrade.free');
                const busyKey = `${tier}:${plan}`;
                return (
                  <motion.div key={tier} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                    className={`rounded-2xl border p-5 ${featured ? 'border-accent/50 bg-gradient-to-br from-accent/10 to-transparent' : 'border-border bg-card'}`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-2xl">{meta.icon}</span>
                        <div>
                          <h3 className="text-base font-display font-bold text-foreground">{meta.name}</h3>
                          <p className="text-[11px] text-muted-foreground italic">“{t(tier === 'pro' ? 'upgrade.proBlurb' : 'upgrade.freeBlurb')}”</p>
                        </div>
                      </div>
                      <div className="text-right">
                        {showPrices && paid && <p className="text-lg font-display font-bold text-foreground tabular-nums">{priceLabel}</p>}
                        {isCurrent
                          ? <span className="text-[10px] font-mono-data uppercase tracking-wider text-accent">{t('upgrade.current')}</span>
                          : (!native && priceInfo && plan === 'annual') && <span className="text-[10px] font-mono-data uppercase tracking-wider text-accent">{priceInfo.annualNote}</span>}
                      </div>
                    </div>

                    <ul className="mt-4 space-y-1.5">
                      {feats.map((f, i) => (
                        <li key={i} className="flex items-start gap-2 text-[13px] text-foreground">
                          <Check className="w-3.5 h-3.5 text-accent mt-0.5 shrink-0" /> {t(f)}
                        </li>
                      ))}
                    </ul>

                    {paid && !isCurrent && showPrices && (
                      <button
                        onClick={iapOn ? () => buyNative(busyKey, applePlan) : () => upgrade(tier as PaidTier)}
                        disabled={busy === busyKey || (iapOn && !applePlan)}
                        className="mt-4 w-full h-12 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-60">
                        {busy === busyKey ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Sparkles className="w-4 h-4" /> {t('upgrade.cta')}</>}
                      </button>
                    )}
                  </motion.div>
                );
              })}
          </div>

          {/* Apple requires a restore path on every app that sells a
              subscription: a member signing in on a new phone must get back
              what they already paid for without paying again. */}
          {iapOn && (
            <button onClick={restore} disabled={busy === 'restore'}
              className="mt-5 w-full h-11 rounded-2xl border border-border text-foreground font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60">
              {busy === 'restore' ? <Loader2 className="w-4 h-4 animate-spin" /> : t('upgrade.restore')}
            </button>
          )}

          {/* An App Store subscription can only be cancelled in Apple's own
              settings — no app is allowed to do it, and a member who cannot
              find the way out reasonably concludes there isn't one. The scheme
              is handed to iOS by the webview, which opens Settings directly. */}
          {iapOn && current === 'pro' && !grantedUntil && provider === 'apple' && (
            <button
              onClick={() => { haptic('light'); window.location.href = 'itms-apps://apps.apple.com/account/subscriptions'; }}
              className="mt-2.5 w-full h-11 rounded-2xl border border-border text-muted-foreground font-semibold text-sm flex items-center justify-center gap-2"
            >
              {t('upgrade.manage')}
            </button>
          )}
          {current === 'pro' && provider === 'stripe' && (
            <p className="mt-2.5 text-[11px] text-muted-foreground text-center">{t('upgrade.manageStripe')}</p>
          )}

          {/* Length, renewal behaviour and how to cancel, plus the two links —
              Apple checks for all of it on the screen that takes the money. */}
          {/* The empty-storefront case has to be tested BEFORE the general
              `iapOn` case: as the second arm of an `iapOn ?` chain it was
              unreachable, so the one message written to expose a
              misconfiguration could never appear. `iapPlans === null` still
              means "asking the store", which is not the same as "nothing to
              sell" and must not show this. */}
          {iapOn && iapPlans === null ? (
            // "Asking the store" and "the store has nothing" produced the same
            // screen before — no prices, no buttons, and boilerplate about
            // Apple ID billing underneath. Name the wait so the difference is
            // visible to a member, and to whoever they send the screenshot to.
            <p className="text-[11px] text-muted-foreground text-center mt-5">
              {t('upgrade.plansLoading')}
            </p>
          ) : iapOn && iapPlans !== null && !iapPlans.length ? (
            // Reached only when the App Store returned nothing to sell. Silence
            // here is what makes a storefront misconfiguration indistinguishable
            // from working software, on the exact screen review looks at.
            <p className="text-[11px] text-muted-foreground text-center mt-5">
              {t('upgrade.plansUnavailable')}
            </p>
          ) : iapOn ? (
            <p className="text-[11px] text-muted-foreground text-center mt-5 leading-relaxed">
              {t('upgrade.iapTerms')}{' '}
              <button onClick={() => navigate('/terms')} className="underline underline-offset-2">{t('upgrade.termsLink')}</button>
              {' · '}
              <button onClick={() => navigate('/privacy')} className="underline underline-offset-2">{t('upgrade.privacyLink')}</button>
            </p>
          ) : (
            <p className="text-[11px] text-muted-foreground text-center mt-5">
              {native
                ? t('upgrade.currentMarked')
                : t('upgrade.webFinePrint')}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default Upgrade;
