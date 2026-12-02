import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import i18n, { setLanguage } from '@/i18n';
import { Capacitor } from '@capacitor/core';
import { LogOut, ChevronRight, Store, Headset, Wallet, Languages, ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import {
  getPayState, startConnectOnboarding, syncConnectStatus,
  getRecentCharges, refundPosCharge, flushQueue, queueSize,
  type PayState, type PosChargeRow,
} from '@/lib/merchant';
import SupportChat from '@/components/SupportChat';
import { useMyVenue } from './useMyVenue';

const MerchantMore = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  // The branch selected app-wide — payments and refunds below are that branch's.
  const { venue, email } = useMyVenue();
  const [supportOpen, setSupportOpen] = useState(false);
  const [pay, setPay] = useState<PayState | null>(null);
  const [payBusy, setPayBusy] = useState(false);
  const [charges, setCharges] = useState<PosChargeRow[]>([]);
  const [refunding, setRefunding] = useState<string | null>(null);
  const [payError, setPayError] = useState(false);
  const [lang, setLang] = useState<'th' | 'en'>(i18n.language === 'en' ? 'en' : 'th');

  useEffect(() => {
    if (!venue) return;
    const v = venue;
    let alive = true;
    (async () => {
      // Back from Stripe onboarding. HashRouter: the param lives in the hash
      // route (/#/more?connect=ok); older return URLs put it before the hash
      // (/more?connect=ok), so read both and clear both.
      const pageParams = new URLSearchParams(window.location.search);
      const connect = searchParams.get('connect') || pageParams.get('connect');
      if (connect) {
        if (pageParams.has('connect')) {
          pageParams.delete('connect');
          const qs = pageParams.toString();
          window.history.replaceState(window.history.state, '', `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`);
        }
        if (searchParams.has('connect')) {
          const next = new URLSearchParams(searchParams);
          next.delete('connect');
          setSearchParams(next, { replace: true });
        }
      }
      getRecentCharges(v.id).then((c) => { if (alive) setCharges(c); }).catch(() => { if (alive) setPayError(true); });

      // Surface a failed read instead of rendering a confident ฿0 — a venue
      // that is live and owed money must never be shown "Set up payments".
      let s: PayState | null = null;
      try { s = await getPayState(v.id); } catch { if (alive) setPayError(true); }
      if (s && alive) { setPay(s); setPayError(false); }

      // Stripe's link expired or the venue backed out: start onboarding again
      // rather than leaving them on "Continue" with no idea why.
      if (connect === 'retry') { if (alive) void setupPayments(); return; }

      // Re-sync from Stripe whenever onboarding is unfinished, not only on the
      // return URL: on device and on a lost redirect, the return never comes,
      // and the venue would sit on "Continue" after Stripe already enabled it.
      if (connect === 'ok' || (s?.optedIn && !s.payoutsEnabled)) {
        const st = await syncConnectStatus(v.id);
        if (!alive) return;
        if (st.payouts_enabled) toast.success(t('merchant.more.paymentsEnabled'));
        else if (connect === 'ok') toast(t('merchant.more.onboardingReceived'));
        if (st.payouts_enabled) {
          getPayState(v.id).then((p) => { if (alive) { setPay(p); setPayError(false); } }).catch(() => {});
        }
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [venue?.id]);

  const doRefund = async (c: PosChargeRow) => {
    if (!window.confirm(t('merchant.more.refundConfirm', { amount: Number(c.amount).toLocaleString() }))) return;
    setRefunding(c.id);
    const res = await refundPosCharge(c.id);
    setRefunding(null);
    if (res.ok) toast.success(t('merchant.more.refunded'));
    else if (res.code === 'already_settled') toast.error(t('merchant.more.paidOutContactSupport'));
    else toast.error(res.error || t('merchant.more.refundFailed'));
    // Either way the row may have moved (refunded, back to succeeded, paid out).
    if (venue) {
      getRecentCharges(venue.id).then(setCharges).catch(() => {});
      getPayState(venue.id).then(setPay).catch(() => {});
    }
  };

  const setupPayments = async () => {
    if (!venue) return;
    setPayBusy(true);
    const res = await startConnectOnboarding(venue.id);
    setPayBusy(false);
    if (!res.url) {
      toast.error(res.error || t('merchant.more.couldNotStartOnboarding'));
      return;
    }

    if (!Capacitor.isNativePlatform()) { window.location.href = res.url; return; }

    // On device this cannot be a same-webview navigation. Stripe's return URL
    // points at partner.routte.to, so the webview would come back as an
    // ordinary web page with no window.Capacitor — isMerchantApp() turns false,
    // the install wall appears, and there is no browser chrome to get back.
    // The venue would have to force-quit mid-onboarding.
    //
    // Open the system browser instead (same shape as Google/Apple sign-in) and
    // re-sync when it closes, so we don't depend on the return URL reaching us
    // at all.
    const { Browser } = await import('@capacitor/browser');
    const finished = await Browser.addListener('browserFinished', async () => {
      finished.remove();
      setPayBusy(true);
      try {
        const st = await syncConnectStatus(venue.id);
        if (st.payouts_enabled) toast.success(t('merchant.more.paymentsEnabled'));
        else toast(t('merchant.more.onboardingReceived'));
        const s = await getPayState(venue.id);
        setPay(s); setPayError(false);
      } catch {
        setPayError(true);
      } finally {
        setPayBusy(false);
      }
    });
    await Browser.open({ url: res.url });
  };

  // Legal pages open in the system browser on device (no browser chrome in the
  // webview to get back from); a plain tab just opens a new one.
  const openLegal = async (url: string) => {
    if (!Capacitor.isNativePlatform()) { window.open(url, '_blank', 'noopener'); return; }
    const { Browser } = await import('@capacitor/browser');
    await Browser.open({ url });
  };

  // Perks recorded offline are kept per account and sync the next time this
  // account signs in here — but say so before signing out, and try once more.
  const logout = async () => {
    await flushQueue().catch(() => 0);
    const left = await queueSize();
    if (left > 0 && !window.confirm(t('merchant.more.unsyncedSignOut', { count: left }))) return;
    await supabase.auth.signOut();
    navigate('/login', { replace: true });
  };

  // App Store 5.1.1(v): an account made in the app can be deleted in the app.
  // The venue's listing, past perks and charges stay with the venue; only
  // this login and its link to the venue go.
  const [deleting, setDeleting] = useState(false);
  const deleteAccount = async () => {
    if (!window.confirm(t('merchant.more.deleteConfirm'))) return;
    setDeleting(true);
    try {
      const { error } = await supabase.rpc('delete_account');
      if (error) throw error;
      const { error: outErr } = await supabase.auth.signOut();
      if (outErr) await supabase.auth.signOut({ scope: 'local' });
      navigate('/login', { replace: true });
    } catch {
      setDeleting(false);
      toast.error(t('merchant.more.deleteFailed'));
    }
  };

  const Row = ({ icon, title, sub, onClick }: { icon: React.ReactNode; title: string; sub: string; onClick: () => void }) => (
    <button onClick={onClick} className="w-full rounded-2xl border border-border surface-2 p-4 flex items-center gap-3 hover:border-accent/40 transition-colors text-left">
      <div className="w-10 h-10 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center shrink-0">{icon}</div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-display font-bold text-foreground">{title}</p>
        <p className="text-[11px] text-muted-foreground mt-0.5">{sub}</p>
      </div>
      <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
    </button>
  );

  return (
    <div className="min-h-screen bg-background safe-area-top pb-12">
      <div className="w-full max-w-[480px] mx-auto px-5">
        {/* Settings is no longer a tab: it opens from the gear on Home, so the
            tab bar holds only the four things a venue does every day. */}
        <header className="pt-5 mb-5 flex items-center gap-3">
          <button onClick={() => navigate('/')} aria-label={t('common.back')} className="w-9 h-9 -ml-1.5 rounded-full flex items-center justify-center hover:bg-secondary/60">
            <ArrowLeft className="w-5 h-5 text-foreground" />
          </button>
          <div>
            <span className="font-logo text-lg tracking-[0.2em] text-foreground">ROUTTE</span>
            <p className="text-[10px] font-mono-data uppercase tracking-[0.22em] text-accent mt-0.5">{t('merchant.more.settings')}</p>
          </div>
        </header>

        {venue && (
          <div className="rounded-2xl border border-border surface-2 p-4 flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center shrink-0"><Store className="w-5 h-5" /></div>
            <div className="min-w-0"><p className="text-sm font-display font-bold text-foreground truncate">{venue.name}</p>{venue.city && <p className="text-[11px] text-muted-foreground">{venue.city}</p>}</div>
          </div>
        )}

        {/* Scan-to-pay — the venue's earnings + Stripe payout/onboarding. */}
        <div className="rounded-2xl border border-border surface-2 p-4 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center shrink-0"><Wallet className="w-5 h-5" /></div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-display font-bold text-foreground">{t('merchant.more.getPaidWithRoutte')}</p>
              <p className={`text-[11px] mt-0.5 ${payError ? 'text-destructive' : 'text-muted-foreground'}`}>
                {payError
                  ? t('merchant.more.payUnavailable')
                  : pay?.payoutsEnabled
                    ? t('merchant.more.payActive', { pct: pay.commissionPct })
                    : pay?.optedIn
                      ? t('merchant.more.payOnboarding')
                      : t('merchant.more.payDefault')}
              </p>
            </div>
            {pay?.payoutsEnabled
              ? <span className="px-2 py-1 rounded-full bg-emerald-500/15 text-emerald-500 text-[10px] font-bold shrink-0">{t('merchant.more.live')}</span>
              : (
                <button onClick={setupPayments} disabled={payBusy}
                  className="px-3 h-9 rounded-xl bg-gradient-accent text-accent-foreground text-[12px] font-bold shrink-0">
                  {payBusy ? '…' : pay?.optedIn ? t('merchant.more.continue') : t('merchant.more.setUp')}
                </button>
              )}
          </div>
          {pay && (pay.todayGross > 0 || pay.pendingNet > 0) && (
            <div className="grid grid-cols-2 gap-2 mt-3">
              <div className="rounded-xl surface-1 border hairline px-3 py-2">
                <p className="text-[9px] font-mono-data uppercase tracking-wider text-muted-foreground">{t('merchant.common.today')}</p>
                <p className="text-base font-display font-bold text-foreground tabular-nums">฿{pay.todayGross.toLocaleString()}</p>
              </div>
              <div className="rounded-xl surface-1 border hairline px-3 py-2">
                <p className="text-[9px] font-mono-data uppercase tracking-wider text-muted-foreground">{t('merchant.more.netToYou')}</p>
                <p className="text-base font-display font-bold text-foreground tabular-nums">฿{pay.pendingNet.toLocaleString()}</p>
              </div>
            </div>
          )}

          {/* Recent charges — the refund surface for mistaken bills */}
          {charges.length > 0 && (
            <div className="mt-3 space-y-1.5">
              {charges.slice(0, 5).map((c) => (
                <div key={c.id} className="flex items-center gap-2 rounded-xl surface-1 border hairline px-3 py-2 text-sm">
                  <span className="tabular-nums font-bold text-foreground">฿{Number(c.amount).toLocaleString()}</span>
                  <span className="text-[10px] text-muted-foreground flex-1">
                    {new Date(c.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                  {c.status === 'succeeded' && c.payout_id ? (
                    // Already transferred to the venue — refund-pos-charge
                    // refuses it; support arranges these by hand.
                    <button onClick={() => setSupportOpen(true)}
                      className="text-[10px] font-semibold text-muted-foreground px-2 py-1 rounded-lg border border-border hover:bg-secondary/60">
                      {t('merchant.more.paidOutRow')}
                    </button>
                  ) : c.status === 'succeeded' || c.status === 'refunding' ? (
                    // 'refunding' = an earlier refund didn't finish; retrying is
                    // safe (the Stripe refund is idempotency-keyed per charge).
                    <button onClick={() => doRefund(c)} disabled={refunding === c.id}
                      className="text-[11px] font-bold text-destructive px-2 py-1 rounded-lg border border-destructive/30 hover:bg-destructive/10 disabled:opacity-50">
                      {refunding === c.id ? '…' : c.status === 'refunding' ? t('merchant.more.retryRefund') : t('merchant.more.refund')}
                    </button>
                  ) : (
                    <span className={`text-[10px] font-bold uppercase ${c.status === 'refunded' ? 'text-muted-foreground' : 'text-red-400'}`}>{t('merchant.status.' + c.status, c.status)}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-2.5">
          <Row icon={<Headset className="w-5 h-5" />} title={t('merchant.more.contactSupport')} sub={t('merchant.more.contactSupportSub')} onClick={() => setSupportOpen(true)} />
        </div>

        {/* Thai is the default for the terminal, but a venue may well have
            staff who read English — the choice sticks once made. */}
        <div className="mt-4 flex items-center justify-between rounded-2xl border border-border surface-2 px-4 py-3">
          <div className="flex items-center gap-3">
            <Languages className="w-5 h-5 text-muted-foreground" />
            <span className="text-sm text-foreground">{t('merchant.more.language')}</span>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-full border border-border">
            {(['th', 'en'] as const).map((lng) => (
              <button
                key={lng}
                onClick={() => { setLanguage(lng); setLang(lng); }}
                className={`px-3 h-8 rounded-full text-[12px] font-bold transition-colors ${
                  lang === lng ? 'bg-gradient-accent text-accent-foreground' : 'text-muted-foreground'
                }`}
              >
                {lng === 'th' ? 'ไทย' : 'EN'}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-8 pt-5 border-t border-border/60">
          <p className="text-[11px] text-muted-foreground mb-3">{email}</p>
          <button onClick={logout} className="w-full p-3 rounded-xl border border-destructive/40 text-destructive flex items-center justify-center gap-2 text-sm font-medium hover:bg-destructive/10 transition-colors">
            <LogOut className="w-4 h-4" /> {t('merchant.common.signOut')}
          </button>
          <div className="mt-3 flex items-center justify-center gap-4 text-[12px] text-muted-foreground">
            <button onClick={() => openLegal('https://routte.to/privacy')} className="underline underline-offset-2 hover:text-foreground transition-colors">
              {t('merchant.more.privacyPolicy')}
            </button>
            <button onClick={() => openLegal('https://routte.to/terms')} className="underline underline-offset-2 hover:text-foreground transition-colors">
              {t('merchant.more.terms')}
            </button>
          </div>
          <button onClick={deleteAccount} disabled={deleting} className="w-full mt-2 p-2.5 text-[12px] text-muted-foreground hover:text-destructive transition-colors disabled:opacity-50">
            {deleting ? t('merchant.more.deleting') : t('merchant.more.deleteAccount')}
          </button>
        </div>
      </div>

      <SupportChat open={supportOpen} onClose={() => setSupportOpen(false)} app="merchant" />
    </div>
  );
};

export default MerchantMore;
