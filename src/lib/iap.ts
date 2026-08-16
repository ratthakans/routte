// In-App Purchase, iOS only.
//
// Apple rejected builds 6 and 7 under guideline 3.1.1: an app may let people
// reach a subscription they bought on the web only if the same subscription is
// also purchasable inside the app. Hiding the paywall was not enough — the app
// grants Trip Pass / Routter / Vanguard, so it has to sell them too.
//
// RevenueCat owns the hard part: renewals, cancellations, refunds, billing
// retry and grace periods. The entitlement it reports is advisory here — the
// tier that actually gates features is written server-side by the
// revenuecat-webhook function into user_subscriptions, the same table and
// columns Stripe writes to. A client that lies about its entitlement therefore
// unlocks nothing.
import { Capacitor } from '@capacitor/core';
// Imported statically, and it has to stay that way. Loading it on demand looked
// tidier — keep a native plugin out of the web bundle — but `import()` becomes
// Vite's preload helper, which waits on a <link rel=modulepreload> that this
// webview never fired load or error for. The promise simply never settled: the
// paywall hung 8s and gave up, every time, for a day. Nothing here touches
// native code at import time; the module only calls registerPlugin, so the web
// build is unaffected and the heavy web implementation stays lazy inside the
// package itself.
import { Purchases, type PurchasesPackage } from '@revenuecat/purchases-capacitor';
import { reportError } from './analytics';
import type { PaidTier } from './billing';

const IOS_KEY = import.meta.env.VITE_REVENUECAT_IOS_KEY as string | undefined;

/**
 * Which RevenueCat entitlement identifier means Pro.
 *
 * Deliberately loose. The identifier is typed into a dashboard by a human, and
 * a mismatch here fails the worst way there is: the purchase succeeds, the
 * money moves, and the app hands over nothing — silently, with no error to
 * chase. Accepting "pro", "Pro", "ROUTTE Pro" and "routte_pro" costs nothing
 * and removes a whole class of that.
 */
const PRO_ENTITLEMENT = /^(routte[\s_-]*)?pro$/i;

/** Exported so a test can hold the real matcher, not a copy of it. */
export const isProEntitlement = (id: string): boolean => PRO_ENTITLEMENT.test(id.trim());

export interface IapPlan {
  /** RevenueCat package identifier, passed back to buy(). */
  id: string;
  tier: PaidTier | 'trip';
  /** Apple's localised price string — never build this yourself. */
  price: string;
  period: 'monthly' | 'annual' | 'once';
  pkg: PurchasesPackage;
}

/**
 * True when this build can actually transact. False on web, on Android, and on
 * an iOS build with no key configured — callers must hide every buy affordance
 * when this is false rather than show a button that cannot work.
 */
export function iapAvailable(): boolean {
  return Capacitor.getPlatform() === 'ios' && !!IOS_KEY;
}

/**
 * Reject if `p` has not settled within `ms`.
 *
 * StoreKit does not always fail — it can simply never answer, and a promise
 * that never settles is worse than one that rejects: it produces a screen stuck
 * on its loading state with nothing written to telemetry. This converts that
 * silence into an error somebody can read.
 */
export function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`timed out after ${ms}ms — the store never answered`)),
      ms,
    );
    p.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

/**
 * Run one step of the store handshake under its own clock, and name it if it
 * fails.
 *
 * "timed out after 15000ms" told us the handshake hung and nothing else — six
 * identical rows, no way to tell loading the plugin from configuring it from
 * asking Apple for products. Those are three different bugs with three
 * different fixes. Each step reports itself now.
 */
async function stage<T>(name: string, ms: number, run: () => Promise<T>): Promise<T> {
  try {
    return await withTimeout(run(), ms);
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    throw new Error(`${name} — ${detail}`);
  }
}

let configuredFor: string | null = null;

/**
 * Point RevenueCat at the signed-in Supabase user so a purchase follows the
 * account rather than the device. Safe to call repeatedly.
 */
export async function initIap(userId: string): Promise<void> {
  if (!iapAvailable() || configuredFor === userId) return;
  // configure() resolves the moment the native side hands the key to the SDK —
  // it does no network work — so a slow clock here means the plugin bridge
  // itself is not answering, not that the store is busy.
  if (!configuredFor) {
    await stage('configure', 8_000, () => Purchases.configure({ apiKey: IOS_KEY!, appUserID: userId }));
  } else {
    await stage('login', 8_000, () => Purchases.logIn({ appUserID: userId }));
  }
  configuredFor = userId;
}

// Match on the package identifier *and* the App Store product id. RevenueCat's
// own package identifiers are often the built-in "$rc_monthly" / "$rc_annual",
// which say nothing about which tier they sell — the product id is the part we
// control end to end, so it is the reliable half.
function idsOf(pkg: PurchasesPackage): string {
  return `${pkg.identifier} ${pkg.product?.identifier ?? ''}`.toLowerCase();
}

function periodOf(pkg: PurchasesPackage): IapPlan['period'] {
  const id = idsOf(pkg);
  if (id.includes('annual') || id.includes('year')) return 'annual';
  if (id.includes('month')) return 'monthly';
  return 'once';
}

function tierOf(pkg: PurchasesPackage): IapPlan['tier'] | null {
  const id = idsOf(pkg);
  // Trip Pass first: it grants Pro, so an id naming both must read as the pass.
  if (id.includes('trip')) return 'trip';
  if (id.includes('pro')) return 'pro';
  return null;
}

/** What Apple will actually sell right now, with Apple's own prices. */
export async function getPlans(): Promise<IapPlan[]> {
  if (!iapAvailable()) return [];
  // The long one by design: this is RevenueCat's config fetch followed by
  // StoreKit's product lookup, and StoreKit talks to Apple over the network.
  const offerings = await stage('get-offerings', 25_000, () => Purchases.getOfferings());
  const packages = offerings.current?.availablePackages ?? [];
  // Three different empties look identical from the paywall: no current
  // offering set in the dashboard, a current offering with no packages, and
  // packages whose products Apple declined to return. Say which.
  if (!packages.length) {
    reportError('iap.empty_offering', 'no purchasable packages', {
      currentOffering: offerings.current?.identifier ?? null,
      allOfferings: Object.keys(offerings.all ?? {}),
    });
  }
  const out: IapPlan[] = [];
  for (const pkg of packages) {
    const tier = tierOf(pkg);
    if (!tier) continue;
    out.push({
      id: pkg.identifier,
      tier,
      price: pkg.product.priceString,
      period: periodOf(pkg),
      pkg,
    });
  }
  return out;
}

export interface IapResult {
  ok: boolean;
  /** True when the user backed out — not an error, show nothing. */
  cancelled?: boolean;
  error?: string;
}

function activeTier(entitlements: Record<string, { isActive: boolean }>): PaidTier | null {
  for (const [key, ent] of Object.entries(entitlements)) {
    if (ent?.isActive && PRO_ENTITLEMENT.test(key.trim())) return 'pro';
  }
  return null;
}

export async function buy(plan: IapPlan): Promise<IapResult> {
  if (!iapAvailable()) return { ok: false, error: 'Purchases are not available on this device.' };
  try {
    // Three minutes, not the seconds used elsewhere: a real purchase includes a
    // person reading Apple's sheet and authenticating. Long enough never to cut
    // off someone who is buying, short enough that a sheet which never appeared
    // becomes an error somebody can read instead of a button that spins on.
    const res = await stage('purchase', 180_000, () => Purchases.purchasePackage({ aPackage: plan.pkg }));
    return { ok: !!activeTier(res.customerInfo.entitlements.active) };
  } catch (e) {
    // The plugin reports a user-initiated cancel as an error; it is not one.
    const err = e as { userCancelled?: boolean; message?: string };
    if (err?.userCancelled) return { ok: false, cancelled: true };
    return { ok: false, error: err?.message || 'Purchase failed.' };
  }
}

/**
 * Required by Apple on every app that sells a subscription: a signed-in user
 * on a new device must be able to get their purchase back without paying.
 */
export async function restore(): Promise<IapResult> {
  if (!iapAvailable()) return { ok: false, error: 'Purchases are not available on this device.' };
  try {
    // Bounded for the same reason getPlans() is: StoreKit can decline to answer
    // at all, and an unbounded await leaves the button spinning with no error,
    // no toast and nothing written down. 30s is generous for a restore.
    const res = await withTimeout(Purchases.restorePurchases(), 30_000);
    return { ok: !!activeTier(res.customerInfo.entitlements.active) };
  } catch (e) {
    return { ok: false, error: (e as { message?: string })?.message || 'Could not restore purchases.' };
  }
}
