import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { openCheckout } from '@/lib/openExternal';
import {
  LogOut, Check, Shield, ChevronRight, Trophy,
  Heart, MapPin, X, Bookmark, QrCode,
  Headset, Sparkles, ArrowLeft, User,
} from 'lucide-react';
import { chosenName } from '@/lib/memberName';
import { cityDisplayName, isSampleLocation, SAMPLE_LOCATION } from '@/lib/cities';
import { daypartLabel } from '@/lib/labels';
import { SampleChip } from '@/components/SampleNotice';
import { sampleCatalogueState } from '@/hooks/useSampleCatalogue';
import SupportChat from '@/components/SupportChat';
import { TIER_META } from '@/lib/passport';
import { useRouteStore } from '@/stores/useRouteStore';
import { useTheme } from '@/hooks/useTheme';

import { supabase } from '@/integrations/supabase/client';
import { syncProfileFromStore } from '@/hooks/useAuthSession';
import InterestsSheet, { ALL_INTERESTS, interestLabel } from '@/components/InterestsSheet';
import { getStopImage } from '@/lib/stopImages';
import { handleImgFallback } from '@/lib/imgFallback';


const Profile = () => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const {
    interests: storedInterests, setInterests, mood, setMood, transport, energy, setEnergy,
    resetForSignOut, savedRoutes, wishlist, toggleWishlist, removeSavedRoute, setCurrentRoute,
  } = useRouteStore();
  useTheme();
  const [saved, setSaved] = useState(false);
  const [editingInterests, setEditingInterests] = useState(false);
  const [savedTab, setSavedTab] = useState<'trips' | 'places'>('trips');
  const [isAdmin, setIsAdmin] = useState(false);
  const [sampleOpen, setSampleOpen] = useState(false);
  useEffect(() => { void sampleCatalogueState().then((s) => setSampleOpen(s.open)); }, []);
  // Admin or demo account: may switch to the demo catalogue.
  const [canDemo, setCanDemo] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [cardLast4, setCardLast4] = useState<string | null>(null);
  const [cardBusy, setCardBusy] = useState(false);
  const [dataOptOut, setDataOptOut] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);



  // The webhook saves the card asynchronously (server-side, regardless of where
  // the browser lands), so we just refetch the last4 after a short beat.
  // Returns the last4 so the caller can tell "saved" from "backed out" — the
  // sheet closing is not evidence a card was added.
  const refetchCard = async (): Promise<string | null> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    const { data: p } = await supabase.from('profiles').select('stripe_card_last4').eq('user_id', user.id).maybeSingle();
    const last4 = (p as any)?.stripe_card_last4 ?? null;
    setCardLast4(last4);
    return last4;
  };

  // Card setup returns to /pay-return, not here, and on device it finishes in a
  // sheet the app doesn't hear from. So whenever the member comes back to the
  // app (tab focus, app resume), re-read the card — the webhook will have
  // written it by then.
  useEffect(() => {
    let removeAppListener: (() => void) | undefined;
    let gone = false;
    const onBack = () => { if (document.visibilityState === 'visible') void refetchCard().catch(() => {}); };
    window.addEventListener('focus', onBack);
    document.addEventListener('visibilitychange', onBack);
    import('@capacitor/app')
      .then(({ App }) => App.addListener('appStateChange', ({ isActive }) => { if (isActive) onBack(); }))
      .then((h) => { if (gone) void h.remove(); else removeAppListener = () => void h.remove(); })
      .catch(() => { /* web build — focus covers it */ });
    return () => {
      gone = true;
      window.removeEventListener('focus', onBack);
      document.removeEventListener('visibilitychange', onBack);
      removeAppListener?.();
    };
  }, []);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setUserEmail(user.email ?? null);
      (supabase.from('profiles') as any).select('display_name, avatar_url, stripe_card_last4').eq('user_id', user.id).maybeSingle()
        .then(({ data: p }: { data: any }) => {
          // Ignore the trigger's email-prefix default so it doesn't masquerade
          // as a real display name (set it on the Passport).
          const chosen = chosenName(p?.display_name, user.email);
          if (chosen) setDisplayName(chosen);
          if (p?.avatar_url) setAvatarUrl(p.avatar_url);
          setCardLast4(p?.stripe_card_last4 ?? null);
        });
      const { data: roleRows } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', user.id);
      const roles = ((roleRows || []) as { role: string }[]).map((r) => r.role);
      setIsAdmin(roles.includes('admin'));
      setCanDemo(roles.includes('admin') || roles.includes('demo'));
      const { data: oo } = await (supabase.rpc as any)('get_data_consent');
      setDataOptOut(oo === true);
    })();
  }, []);

  const toggleDataConsent = async () => {
    const next = !dataOptOut;
    setDataOptOut(next);
    const { error } = await (supabase.rpc as any)('set_data_consent', { p_opted_out: next });
    if (error) { setDataOptOut(!next); return; }
  };

  // Sync preference changes back to the user's profile row (debounced)
  useEffect(() => {
    const t = setTimeout(async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) await syncProfileFromStore(user.id);
    }, 400);
    return () => clearTimeout(t);
  }, [storedInterests, mood, transport]);



  const flashSaved = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 1200);
  };

  const handleLogout = async () => {
    // Drop this account's push tokens so a shared device stops its notifications.
    try { await (supabase.rpc as any)('unregister_my_push_tokens'); } catch { /* best-effort */ }
    // The SIGNED_OUT listener (useAuthSession) clears this member's routes,
    // wishlist, trip and prefs. A sign-out that failed (offline) left the
    // session — and so the data — theirs; say so instead of pretending.
    const { error } = await supabase.auth.signOut();
    if (error) { toast.error(t('profile.signOutFailed')); return; }
    navigate('/');
  };

  const [deleting, setDeleting] = useState(false);
  const handleDeleteAccount = async () => {
    if (!window.confirm(t('profile.deleteConfirm'))) return;
    setDeleting(true);
    try {
      const { error } = await (supabase.rpc as any)('delete_account');
      if (error) throw error;
      // The account is gone, so nothing on this phone is anyone's any more:
      // drop the session locally even if the server call can't be made, and
      // clear the data whether or not a SIGNED_OUT event follows.
      const { error: outErr } = await supabase.auth.signOut();
      if (outErr) await supabase.auth.signOut({ scope: 'local' });
      resetForSignOut();
      navigate('/');
    } catch (e) {
      setDeleting(false);
      toast.error(t('profile.deleteFailed'));
    }
  };

  // Newest first, and collapse re-saves of the same route (same name+city kept
  // showing as 3 identical "Temples & Steam" cards) down to the latest copy.
  const sortedRoutes = [...savedRoutes]
    .sort((a, b) => (b.savedAt || '').localeCompare(a.savedAt || ''))
    .filter((r, i, arr) => arr.findIndex((x) => x.name === r.name && x.city === r.city) === i);
  // Counted off the same de-duplicated list the cards show, so the numbers agree.
  const completedTrips = sortedRoutes.filter((r) => r.completedAt).length;

  return (
    <div className="min-h-screen flex flex-col bg-background pb-24 md:pb-24">
      <div className="w-full max-w-3xl md:max-w-4xl mx-auto md:px-8 flex flex-col flex-1">
      {/* Header — Home-aligned */}
      <header className="flex items-center gap-3 px-5 pt-4 shrink-0">
        {/* Account lives behind the Passport tab now — one place for "you". */}
        <button
          onClick={() => navigate('/passport')}
          className="w-9 h-9 -ml-1 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
          aria-label={t('common.back')}
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <span className="text-lg font-logo text-foreground">ROUTTE</span>
          <p className="text-[10px] text-muted-foreground tracking-wider flex items-center gap-1.5 mt-0.5">
            <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
            <span className="text-accent font-medium">{t('profile.account')}</span>
            <span>· {displayName || t('profile.memberName')}</span>
          </p>
        </div>

      </header>

      {/* IDENTITY — who you are + one stats row (replaces the stock-photo hero
          that showed the same streak/trips twice and never showed the user) */}
      <motion.div
        initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}
        className="relative mx-5 mt-4 rounded-3xl border border-border surface-2 p-5 shrink-0 overflow-hidden"
      >
        {/* Fluid accent — two blurred orbs drifting behind the identity */}
        <motion.div aria-hidden className="pointer-events-none absolute -top-16 -right-10 w-56 h-56 rounded-full bg-accent/25 blur-[70px]"
          animate={{ x: [0, 24, -12, 0], y: [0, 18, 34, 0], scale: [1, 1.12, 0.94, 1] }}
          transition={{ duration: 16, repeat: Infinity, ease: 'easeInOut' }} />
        <motion.div aria-hidden className="pointer-events-none absolute -bottom-20 -left-12 w-52 h-52 rounded-full bg-[hsl(280_70%_60%/0.16)] blur-[64px]"
          animate={{ x: [0, -18, 14, 0], y: [0, -14, 20, 0], scale: [1, 1.08, 0.92, 1] }}
          transition={{ duration: 20, repeat: Infinity, ease: 'easeInOut', delay: 2 }} />
        <div className="relative flex items-center gap-3.5">
          <button
            onClick={() => navigate('/passport')}
            className="w-14 h-14 rounded-full shrink-0 overflow-hidden border-2 border-accent/40 bg-secondary flex items-center justify-center"
            aria-label={t('profile.openPassport')}
          >
            {avatarUrl
              ? <img src={avatarUrl} alt="" className="w-full h-full object-cover" />
              : displayName
                ? <span className="font-display font-bold text-lg text-muted-foreground">{displayName.slice(0, 2).toUpperCase()}</span>
                : <User className="w-6 h-6 text-muted-foreground" />}
          </button>
          <div className="min-w-0 flex-1">
            <p className="font-display font-bold text-lg text-foreground truncate leading-tight">
              {displayName || t('profile.memberName')}
            </p>
            {userEmail && <p className="text-[11px] text-muted-foreground truncate mt-0.5">{userEmail}</p>}
          </div>
          <button
            onClick={() => navigate('/passport')}
            className="inline-flex items-center gap-1 px-3 h-8 rounded-full border border-accent/40 bg-accent/10 text-accent text-[11px] font-bold shrink-0 hover:bg-accent/15 transition-colors"
          >
            {t('passport.label')} <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 mt-4">
          {/* Three counts that mean the same here as everywhere else: days
              actually gone on, Routtes kept, places kept. (A streak counter
              and a trips total that disagreed with the list below are gone.) */}
          {([
            [Trophy, `${completedTrips}`, t('profile.statGone')],
            [Bookmark, `${sortedRoutes.length}`, t('profile.statRouttes')],
            [Heart, `${wishlist.length}`, t('profile.statPlaces')],
          ] as const).map(([Icon, value, label], i) => (
            <div key={i} className="rounded-2xl surface-1 border hairline px-3 py-2.5 text-center">
              <Icon className="w-3.5 h-3.5 text-accent mx-auto" />
              <p className="text-lg font-display font-bold text-foreground leading-tight mt-1 tabular-nums">{value}</p>
              <p className="text-[9px] text-muted-foreground uppercase tracking-wider truncate">{label}</p>
            </div>
          ))}
        </div>

      </motion.div>

      <div className="flex-1 px-5 pt-4 pb-3 space-y-4">
        {saved && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-1.5 text-[11px] text-emerald-400">
            <Check className="w-3 h-3" /> {t('common.saved')}
          </motion.div>

        )}

        {/* Your vibe & interests — compact summary; full editing lives on Preferences */}
        {(() => {
          const labels = ALL_INTERESTS.filter((i) => storedInterests.includes(i.id)).map((i) => interestLabel(t, i.id));
          const summary = [
            ...labels.slice(0, 3),
          ].filter(Boolean).join(' · ');
          const more = labels.length > 3 ? ` +${labels.length - 3}` : '';
          return (
            <button
              onClick={() => navigate('/preferences')}
              className="w-full rounded-2xl border border-border surface-2 p-3.5 flex items-center gap-3 hover:border-accent/40 transition-colors text-left"
            >
              <Heart className="w-4 h-4 text-accent shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-[10px] font-mono-data font-bold uppercase tracking-[0.2em] text-muted-foreground">{t('profile.vibeInterests')}</p>
                <p className="text-sm font-medium text-foreground mt-0.5 truncate">
                  {summary ? <>{summary}<span className="text-muted-foreground">{more}</span></> : t('profile.pickVibe')}
                </p>
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
            </button>
          );
        })()}





        {/* Saved (Trips + Places) */}
        <section>
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Bookmark className="w-3 h-3" /> {t('profile.saved')}
            </h2>
          </div>
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl surface-2 mb-3">
            {(['trips', 'places'] as const).map((tb) => {
              const sel = savedTab === tb;
              const count = tb === 'trips' ? sortedRoutes.length : wishlist.length;
              return (
                <button key={tb} onClick={() => setSavedTab(tb)}
                  className={`relative h-10 rounded-xl flex items-center justify-center gap-1.5 text-[11px] font-bold transition-colors ${sel ? 'text-accent-foreground' : 'text-muted-foreground'}`}>
                  {sel && <motion.span layoutId="saved-profile-tab" className="absolute inset-0 rounded-xl bg-gradient-accent" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
                  <span className="relative">{t(`profile.savedTabs.${tb}`)}</span>
                  <span className={`relative text-[10px] px-1.5 py-0.5 rounded-full ${sel ? 'bg-background/20' : 'bg-secondary'}`}>{count}</span>
                </button>
              );
            })}
          </div>


          {savedTab === 'trips' && (
            <div className="space-y-2">
              {sortedRoutes.length === 0 ? (
                <div className="text-center py-8 rounded-2xl border border-dashed border-border">
                  <p className="text-xs text-muted-foreground">{t('profile.noRouttes')}</p>

                </div>
              ) : (
                sortedRoutes.slice(0, 5).map((r) => (
                  <div key={r.id + r.savedAt} className="relative rounded-2xl border border-border bg-card overflow-hidden">
                    <button onClick={() => { setCurrentRoute(r); navigate('/route'); }} className="w-full text-left p-3">
                      <div className="flex items-center gap-2 mb-1 flex-wrap pr-7">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${r.completedAt ? 'bg-emerald-500/15 text-emerald-400' : 'bg-coral-light text-accent'}`}>{r.completedAt ? t('profile.tripGone') : t('profile.tripNotYet')}</span>
                        {isSampleLocation(r.city) && <SampleChip />}
                        {r.daypart && <span className="text-[10px] text-muted-foreground">{daypartLabel(r.daypart)}</span>}
                        <span className="text-[10px] text-muted-foreground">{new Date(r.savedAt).toLocaleDateString(i18n.language === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short' })}</span>
                      </div>
                      <h3 className="text-sm font-display font-bold text-foreground">{r.name}</h3>
                      <div className="flex items-center gap-3 text-[11px] text-muted-foreground mt-0.5">
                        <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{cityDisplayName(r.city, i18n.language)}</span>
                        <span>{t('common.stops')}: {r.stops.length}</span>
                      </div>
                    </button>
                    <button onClick={() => { removeSavedRoute(r.id); toast.success(t('profile.routteRemoved')); }}
                      aria-label={t('common.remove')}
                      className="absolute top-2 right-2 w-7 h-7 rounded-full flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors">
                      <X className="w-3.5 h-3.5" />
                    </button>

                  </div>
                ))
              )}
            </div>
          )}

          {savedTab === 'places' && (
            <div className="grid grid-cols-2 gap-2">
              {wishlist.length === 0 ? (
                <div className="col-span-2 text-center py-8 rounded-2xl border border-dashed border-border">
                  <p className="text-xs text-muted-foreground mb-2">{t('profile.noPlaces')}</p>
                  <button onClick={() => navigate('/explore')} className="px-3 py-1.5 rounded-full bg-gradient-accent text-accent-foreground text-[11px] font-bold">
                    {t('profile.browseExplore')}
                  </button>

                </div>
              ) : (
                wishlist.slice(0, 6).map((p) => (
                  <div key={p.id} className="relative rounded-2xl overflow-hidden border border-border bg-card">
                    <div className="relative h-24">
                      <img src={(p as any).photoUrl || getStopImage((p as any).imageQuery, p.id, p.name)} alt={p.name} className="w-full h-full object-cover" onError={handleImgFallback((p as any).imageQuery, p.id, p.name)}  loading="lazy" decoding="async" />
                      <button onClick={() => toggleWishlist(p as any)} className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-background/80 backdrop-blur-md flex items-center justify-center text-foreground">
                        <Heart className="w-3 h-3 fill-accent text-accent" />
                      </button>
                    </div>
                    <div className="p-2">
                      <p className="text-[11px] font-display font-semibold text-foreground line-clamp-1">{p.name}</p>
                      <div className="flex items-center gap-1 text-[10px] text-muted-foreground mt-0.5">
                        {p.category}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </section>

        {/* Membership — the way to the plan screen, one tap from the tab bar.
            It used to be reachable only through the Passport, behind a small
            tier chip beside the member's name that gives no sign it is a
            storefront. App Review looked for the In-App Purchases, did not find
            them, and stopped there (2.1(b)); a customer looking to subscribe
            would have done the same. */}
        <section className="space-y-2">
          <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-wider text-muted-foreground mb-2">{t('profile.membership')}</h2>
          <button
            onClick={() => navigate('/upgrade')}
            className="w-full p-3.5 rounded-xl border border-accent/40 bg-gradient-to-br from-accent/12 to-transparent flex items-center gap-3 text-left active:scale-[0.99] transition-transform"
          >
            <Sparkles className="w-4 h-4 text-accent shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-display font-bold text-foreground">{TIER_META.pro.name}</p>
              <p className="text-[11px] text-muted-foreground leading-snug">{t('profile.planRowSub')}</p>
            </div>
            <span className="text-[11px] font-bold text-accent shrink-0">{t('profile.planRowCta')}</span>
            <ChevronRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
          </button>
        </section>

        {/* Payment — card on file for scan-to-pay at partner venues */}
        <section className="space-y-2">
          <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-wider text-muted-foreground mb-2">{t('profile.payment')}</h2>
          <div className="w-full p-3.5 rounded-xl border border-border surface-2 flex items-center gap-3">
            <QrCode className="w-4 h-4 text-accent shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground">
                {cardLast4 ? t('profile.cardOnFile', { last4: cardLast4 }) : t('profile.scanToPayCard')}
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {cardLast4
                  ? t('profile.cardHelpSaved')
                  : t('profile.cardHelpEmpty')}
              </p>
            </div>
            <button
              onClick={async () => {
                setCardBusy(true);
                // A saved card means venues will send charge requests, which
                // arrive as notifications — the natural moment to ask.
                void import('@/lib/push').then((m) => m.askForPush()).catch(() => {});
                const { createCardSetupSession } = await import('@/lib/billing');
                const res = await createCardSetupSession();
                setCardBusy(false);
                if (!res.url) { toast.error(res.error || t('profile.couldNotOpenCard')); return; }
                // openCheckout keeps the app's own webview out of Stripe on
                // device and calls back once the sheet closes; confirm only if
                // the webhook actually left a card behind.
                await openCheckout(res.url, async () => {
                  if (await refetchCard()) toast.success(t('profile.cardSaved'));
                });
              }}
              disabled={cardBusy}
              className="px-3 h-9 rounded-xl border border-accent/40 text-accent text-[12px] font-bold shrink-0"
            >
              {cardBusy ? '…' : cardLast4 ? t('profile.change') : t('profile.addCard')}
            </button>
          </div>
        </section>

        {/* Settings — language, data, support */}
        <section className="space-y-2">
          <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-wider text-muted-foreground mb-2">{t('profile.settings')}</h2>
          {/* Sample places — the labelled sample catalogue. Every member sees
              this switch while the catalogue is open (app_flags); admin and
              demo accounts keep it as Demo mode after it closes. Off = real
              places only (previewOptOut), which useSampleCatalogue respects. */}
          {(canDemo || sampleOpen) && (() => {
            const on = isSampleLocation(useRouteStore.getState().lastLocation);
            return (
              <button
                onClick={() => {
                  const st = useRouteStore.getState();
                  st.clearCurrentRoute?.();
                  if (on) { st.setPreviewOptOut(true); st.setLastLocation('Chiang Mai, Thailand'); }
                  else { st.setPreviewOptOut(false); st.setLastLocation(SAMPLE_LOCATION); }
                  toast.success(on ? t('profile.demoOff') : t('profile.demoOn'));
                  navigate('/home');
                }}
                className={`w-full p-3.5 rounded-xl border flex items-center justify-between text-left ${on ? 'border-accent/50 bg-accent/10' : 'border-border surface-2'}`}
              >
                <div>
                  <p className="text-sm font-medium text-foreground">{t('profile.demoTitle')}</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">{t('profile.demoSub')}</p>
                </div>
                <span className={`text-[11px] font-bold px-2.5 h-7 inline-flex items-center rounded-full ${on ? 'bg-gradient-accent text-accent-foreground' : 'surface-1 border hairline text-muted-foreground'}`}>
                  {on ? t('profile.demoOnChip') : t('profile.demoOffChip')}
                </span>
              </button>
            );
          })()}
          {/* Language — explicit choice persists; default follows the device */}
          <div className="w-full p-3.5 rounded-xl border border-border surface-2 flex items-center justify-between">
            <p className="text-sm font-medium text-foreground">Language · ภาษา</p>
            <div className="flex rounded-full surface-1 border hairline p-0.5 gap-0.5">
              {(['en', 'th'] as const).map((l) => (
                <button key={l}
                  onClick={async () => { const { setLanguage } = await import('@/i18n'); setLanguage(l); }}
                  className={`px-3 h-8 rounded-full text-[12px] font-bold transition-colors ${
                    i18n.language === l ? 'bg-gradient-accent text-accent-foreground' : 'text-muted-foreground'
                  }`}>
                  {l === 'en' ? 'EN' : 'ไทย'}
                </button>
              ))}
            </div>
          </div>
          <div className="w-full p-3.5 rounded-xl border border-border surface-2 flex items-center gap-3">
            <Shield className="w-4 h-4 text-accent shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground">{t('profile.shareInsights')}</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">{t('profile.shareInsightsHint')}</p>
            </div>
            <button
              onClick={toggleDataConsent}
              role="switch" aria-checked={!dataOptOut}
              className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${!dataOptOut ? 'bg-accent' : 'bg-secondary'}`}
            >
              <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${!dataOptOut ? 'translate-x-5' : ''}`} />
            </button>
          </div>
          <button onClick={() => navigate('/how-routte-chooses')} className="w-full flex items-center justify-between p-3 rounded-xl border border-border surface-2 text-left hover:border-accent/40 transition-colors">
            <span className="text-[13px] text-foreground">{t('howChooses.link')}</span>
            <ChevronRight className="w-4 h-4 text-muted-foreground" />
          </button>
          <button onClick={() => navigate('/data-terms')} className="w-full flex items-center justify-between p-3 rounded-xl border border-border surface-2 text-left hover:border-accent/40 transition-colors">
            <span className="text-[13px] text-foreground">{t('profile.howWeUseData')}</span>
            <ChevronRight className="w-4 h-4 text-muted-foreground" />
          </button>
          <button onClick={() => setSupportOpen(true)} className="w-full flex items-center gap-2 p-3 rounded-xl border border-border surface-2 text-left hover:border-accent/40 transition-colors">
            <Headset className="w-4 h-4 text-accent shrink-0" />
            <span className="text-[13px] text-foreground flex-1">{t('merchant.more.contactSupport')}</span>
            <ChevronRight className="w-4 h-4 text-muted-foreground" />
          </button>
        </section>

        <section className="space-y-2 pt-1">
          <button onClick={handleLogout} className="w-full p-3 rounded-xl border border-destructive/40 text-destructive flex items-center justify-center gap-2 text-sm font-medium hover:bg-destructive/10 transition-colors">
            <LogOut className="w-4 h-4" /> {t('profile.signOut')}
          </button>
          <div className="flex items-center justify-center gap-4 pt-1">
            <button onClick={() => navigate('/privacy')} className="text-[12px] text-muted-foreground hover:text-foreground">{t('auth.privacy')}</button>
            <span className="text-border">·</span>
            <button onClick={() => navigate('/terms')} className="text-[12px] text-muted-foreground hover:text-foreground">{t('auth.termsLink')}</button>
          </div>
          <button onClick={handleDeleteAccount} disabled={deleting} className="w-full p-2.5 text-[12px] text-muted-foreground hover:text-destructive transition-colors disabled:opacity-50">
            {deleting ? t('profile.deleting') : t('profile.deleteAccount')}
          </button>
        </section>

        <p className="text-[10px] text-muted-foreground text-center pt-2">
          {t('profile.footer')}
        </p>

      </div>

      <InterestsSheet
        open={editingInterests}
        onClose={() => { setEditingInterests(false); flashSaved(); }}
        selected={storedInterests}
        onChange={setInterests}
        energy={energy}
        onEnergyChange={setEnergy}
      />
      <SupportChat open={supportOpen} onClose={() => setSupportOpen(false)} app="member" />
      </div>
    </div>
  );
};

export default Profile;
