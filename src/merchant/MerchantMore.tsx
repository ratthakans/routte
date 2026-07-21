import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import i18n, { setLanguage } from '@/i18n';
import { Capacitor } from '@capacitor/core';
import { TrendingUp, Users, LogOut, ChevronRight, Loader2, Store, Headset, Wallet , Languages } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import {
  getMyVenues, createPoiCheckout, getPayState, startConnectOnboarding, syncConnectStatus,
  getRecentCharges, refundPosCharge,
  type Venue, type PayState, type PosChargeRow,
} from '@/lib/merchant';
import { getMyAdminCommunities } from '@/lib/communityAdmin';
import BoostPoiSheet, { type BoostTier } from '@/components/BoostPoiSheet';
import SupportChat from '@/components/SupportChat';
import MerchantNav from './MerchantNav';

const MerchantMore = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [venue, setVenue] = useState<Venue | null>(null);
  const [email, setEmail] = useState('');
  const [isCommAdmin, setIsCommAdmin] = useState(false);
  const [boostOpen, setBoostOpen] = useState(false);
  const [boosting, setBoosting] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [pay, setPay] = useState<PayState | null>(null);
  const [payBusy, setPayBusy] = useState(false);
  const [charges, setCharges] = useState<PosChargeRow[]>([]);
  const [refunding, setRefunding] = useState<string | null>(null);
  const [payError, setPayError] = useState(false);
  const [lang, setLang] = useState<'th' | 'en'>(i18n.language === 'en' ? 'en' : 'th');

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { navigate('/login', { replace: true }); return; }
      setEmail(user.email ?? '');
      const vs = await getMyVenues(user.id);
      if (!vs.length) { navigate('/register', { replace: true }); return; }
      const v = vs[0] ?? null;
      setVenue(v);
      getMyAdminCommunities(user.id).then((c) => setIsCommAdmin(c.length > 0)).catch(() => {});
      if (v) {
        // Returning from Stripe onboarding → re-sync enabled flags first.
        if (searchParams.get('connect') === 'ok') {
          const st = await syncConnectStatus(v.id);
          if (st.payouts_enabled) toast.success(t('merchant.more.paymentsEnabled'));
          else toast(t('merchant.more.onboardingReceived'));
          searchParams.delete('connect');
          setSearchParams(searchParams, { replace: true });
        }
        // Surface a failed read instead of rendering a confident ฿0 — a venue
        // that is live and owed money must never be shown "Set up payments".
        getPayState(v.id).then((s) => { setPay(s); setPayError(false); }).catch(() => setPayError(true));
        getRecentCharges(v.id).then(setCharges).catch(() => setPayError(true));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate]);

  const doRefund = async (c: PosChargeRow) => {
    if (!window.confirm(t('merchant.more.refundConfirm', { amount: Number(c.amount).toLocaleString() }))) return;
    setRefunding(c.id);
    const res = await refundPosCharge(c.id);
    setRefunding(null);
    if (res.ok) {
      toast.success(t('merchant.more.refunded'));
      if (venue) { getRecentCharges(venue.id).then(setCharges); getPayState(venue.id).then(setPay); }
    } else {
      toast.error(res.error || t('merchant.more.refundFailed'));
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

  const promote = async (tier: BoostTier) => {
    if (tier === 'free' || !venue) { setBoostOpen(false); return; }
    setBoosting(true);
    const res = await createPoiCheckout(venue.id, tier === 'featured' ? 'premium' : 'pro');
    setBoosting(false);
    if (res.url) {
      // Same reason as setupPayments: a same-webview navigation strands the
      // venue on a web page with no way back into the app.
      if (Capacitor.isNativePlatform()) {
        const { Browser } = await import('@capacitor/browser');
        await Browser.open({ url: res.url });
      } else {
        window.location.href = res.url;
      }
      setBoostOpen(false);
      return;
    }
    if (!res.configured) { toast(t('merchant.more.paymentsBeingSetUp')); setBoostOpen(false); return; }
    toast.error(res.error || t('merchant.more.couldNotStartCheckout'));
  };

  const logout = async () => { await supabase.auth.signOut(); navigate('/login', { replace: true }); };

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
    <div className="min-h-screen bg-background safe-area-top pb-24">
      <div className="w-full max-w-[480px] mx-auto px-5">
        <header className="pt-5 mb-5">
          <span className="font-logo text-lg tracking-[0.2em] text-foreground">ROUTTE</span>
          <p className="text-[10px] font-mono-data uppercase tracking-[0.22em] text-accent mt-0.5">{t('merchant.common.more')}</p>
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
                    ? t('merchant.more.payActive', { pct: pay.commissionPct, floor: pay.commissionFloor })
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
                  {c.status === 'succeeded' ? (
                    <button onClick={() => doRefund(c)} disabled={refunding === c.id}
                      className="text-[11px] font-bold text-destructive px-2 py-1 rounded-lg border border-destructive/30 hover:bg-destructive/10 disabled:opacity-50">
                      {refunding === c.id ? '…' : t('merchant.more.refund')}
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
          <Row icon={<TrendingUp className="w-5 h-5" />} title={t('merchant.more.getDiscovered')} sub={t('merchant.more.getDiscoveredSub')} onClick={() => setBoostOpen(true)} />
          {isCommAdmin && (
            <Row icon={<Users className="w-5 h-5" />} title={t('merchant.more.manageCommunity')} sub={t('merchant.more.manageCommunitySub')} onClick={() => navigate('/community')} />
          )}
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
        </div>
      </div>

      <BoostPoiSheet open={boostOpen} onClose={() => setBoostOpen(false)} onChoose={promote} />
      <SupportChat open={supportOpen} onClose={() => setSupportOpen(false)} app="merchant" />
      {boosting && <div className="fixed inset-0 z-[70] bg-foreground/40 flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-accent-foreground" /></div>}
      <MerchantNav />
    </div>
  );
};

export default MerchantMore;
