import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import {
  LogOut, Check, Shield, ChevronRight, Trophy,
  Flame, Heart, MapPin, Trash2, Bookmark, Star, Bell, QrCode,
  Users, CalendarDays, Headset,
} from 'lucide-react';
import SupportChat from '@/components/SupportChat';
import { useRouteStore } from '@/stores/useRouteStore';
import { useTheme } from '@/hooks/useTheme';

import { supabase } from '@/integrations/supabase/client';
import { syncProfileFromStore } from '@/hooks/useAuthSession';
import InterestsSheet, { ALL_INTERESTS } from '@/components/InterestsSheet';
import { getStopImage } from '@/lib/stopImages';
import { handleImgFallback } from '@/lib/imgFallback';


const Profile = () => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const {
    interests: storedInterests, setInterests, mood, transport, setTransport, energy, setEnergy,
    clearCurrentRoute, savedRoutes, wishlist, toggleWishlist, removeSavedRoute, setCurrentRoute, streakDays,
  } = useRouteStore();
  const streak = streakDays();
  const completedTrips = savedRoutes.filter((r) => r.completedAt).length;
  useTheme();
  const [saved, setSaved] = useState(false);
  const [editingInterests, setEditingInterests] = useState(false);
  const [savedTab, setSavedTab] = useState<'trips' | 'places'>('trips');
  const [isAdmin, setIsAdmin] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [cardLast4, setCardLast4] = useState<string | null>(null);
  const [cardBusy, setCardBusy] = useState(false);
  const [dataOptOut, setDataOptOut] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);

  const currentMoodLabel = mood ? t(`onboarding.moods.${mood}`) : t('profile.pickVibe');


  // The webhook saves the card asynchronously (server-side, regardless of where
  // the browser lands), so we just refetch the last4 after a short beat.
  const refetchCard = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data: p } = await supabase.from('profiles').select('stripe_card_last4').eq('user_id', user.id).maybeSingle();
    setCardLast4((p as any)?.stripe_card_last4 ?? null);
  };

  // Web: Stripe redirects back to /profile?card=ok in the same tab.
  useEffect(() => {
    const usp = new URLSearchParams(window.location.search);
    if (usp.get('card') !== 'ok') return;
    toast.success('Card saved — you can now scan-to-pay at partner venues 💳');
    window.history.replaceState({}, '', window.location.pathname);
    const t = setTimeout(refetchCard, 2500);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setUserEmail(user.email ?? null);
      const emailPrefix = user.email?.split('@')[0] ?? '';
      (supabase.from('profiles') as any).select('display_name, avatar_url, stripe_card_last4').eq('user_id', user.id).maybeSingle()
        .then(({ data: p }: { data: any }) => {
          // Ignore the trigger's email-prefix default so it doesn't masquerade
          // as a real display name (set it on the Passport).
          const dn = (p?.display_name ?? '').trim();
          if (dn && dn !== emailPrefix) setDisplayName(dn);
          if (p?.avatar_url) setAvatarUrl(p.avatar_url);
          setCardLast4(p?.stripe_card_last4 ?? null);
        });
      const { data } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', user.id)
        .eq('role', 'admin')
        .maybeSingle();
      setIsAdmin(!!data);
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
    await supabase.auth.signOut();
    clearCurrentRoute();
    navigate('/');
  };

  const [deleting, setDeleting] = useState(false);
  const handleDeleteAccount = async () => {
    if (!window.confirm('Delete your account and all your data permanently? This cannot be undone.')) return;
    setDeleting(true);
    try {
      const { error } = await (supabase.rpc as any)('delete_account');
      if (error) throw error;
      await supabase.auth.signOut();
      clearCurrentRoute();
      navigate('/');
    } catch (e) {
      setDeleting(false);
      toast.error('Could not delete account. Please try again or contact support.');
    }
  };

  const selectedInterests = ALL_INTERESTS.filter((i) => storedInterests.includes(i.id));
  // Newest first, and collapse re-saves of the same route (same name+city kept
  // showing as 3 identical "Temples & Steam" cards) down to the latest copy.
  const sortedRoutes = [...savedRoutes]
    .sort((a, b) => (b.savedAt || '').localeCompare(a.savedAt || ''))
    .filter((r, i, arr) => arr.findIndex((x) => x.name === r.name && x.city === r.city) === i);

  return (
    <div className="min-h-screen flex flex-col bg-background pb-24 md:pb-24">
      <div className="w-full max-w-3xl md:max-w-4xl mx-auto md:px-8 flex flex-col flex-1">
      {/* Header — Home-aligned */}
      <header className="flex items-center justify-between px-5 pt-4 shrink-0">
        <div>
          <span className="text-lg font-logo text-foreground">ROUTTE</span>
          <p className="text-[10px] text-muted-foreground tracking-wider flex items-center gap-1.5 mt-0.5">
            <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
            <span className="text-accent font-medium">{t('nav.you')}</span>
            <span>· {userEmail ? userEmail.split('@')[0] : t('profile.explorer')}</span>
          </p>
        </div>
        <button
          onClick={() => navigate('/notifications')}
          className="relative w-9 h-9 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
          aria-label={t('nav.notifications')}
        >
          <Bell className="w-[18px] h-[18px]" />
        </button>

      </header>

      {/* IDENTITY — who you are + one stats row (replaces the stock-photo hero
          that showed the same streak/trips twice and never showed the user) */}
      <motion.div
        initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}
        className="mx-5 mt-4 rounded-3xl border border-border surface-2 p-5 shrink-0"
      >
        <div className="flex items-center gap-3.5">
          <button
            onClick={() => navigate('/passport')}
            className="w-14 h-14 rounded-full shrink-0 overflow-hidden border-2 border-accent/40 bg-secondary flex items-center justify-center"
            aria-label="Open passport"
          >
            {avatarUrl
              ? <img src={avatarUrl} alt="" className="w-full h-full object-cover" />
              : <span className="font-display font-bold text-lg text-muted-foreground">
                  {(displayName || userEmail || 'R').slice(0, 2).toUpperCase()}
                </span>}
          </button>
          <div className="min-w-0 flex-1">
            <p className="font-display font-bold text-lg text-foreground truncate leading-tight">
              {displayName || (userEmail ? userEmail.split('@')[0] : t('profile.explorer'))}
            </p>
            {userEmail && <p className="text-[11px] text-muted-foreground truncate mt-0.5">{userEmail}</p>}
          </div>
          {streak > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-coral-light text-accent text-[11px] font-bold shrink-0">
              <Flame className="w-3 h-3" /> {streak}d
            </span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 mt-4">
          {([
            [Flame, `${streak}`, 'Streak'],
            [Trophy, `${completedTrips}`, t('common.trips')],
            [Heart, `${wishlist.length}`, t('common.saved')],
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

        {/* Passport entry */}
        <button
          onClick={() => navigate('/passport')}
          className="w-full rounded-2xl border border-accent/30 bg-gradient-to-br from-accent/12 to-transparent p-4 flex items-center gap-3 hover:border-accent/50 transition-colors text-left"
        >
          <div className="w-11 h-11 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center shrink-0">
            <QrCode className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-display font-bold text-foreground">Routte Passport</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">Your badges & perks — show it to redeem.</p>
          </div>
          <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
        </button>

        {/* Explore Routte — moved off the passport card to keep it clean */}
        <section className="grid grid-cols-2 gap-2">
          <button onClick={() => navigate('/communities')} className="rounded-2xl border border-border surface-2 p-3.5 text-left hover:border-accent/40 transition-colors">
            <Users className="w-5 h-5 text-accent" />
            <p className="text-sm font-display font-bold text-foreground mt-2">Communities</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">Earn badges & member perks</p>
          </button>
          <button onClick={() => navigate('/events')} className="rounded-2xl border border-border surface-2 p-3.5 text-left hover:border-accent/40 transition-colors">
            <CalendarDays className="w-5 h-5 text-accent" />
            <p className="text-sm font-display font-bold text-foreground mt-2">Meetups</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">Events near you</p>
          </button>
        </section>

        {/* Inline interests editor */}
        <section>
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground">{t('explore.yourInterests')}</h2>
            <button
              onClick={() => setEditingInterests(true)}
              className="text-[10px] font-bold uppercase tracking-wider text-accent hover:text-accent/80"
            >
              {t('explore.editAll')}
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(() => {
              const selSet = new Set(storedInterests);
              const ordered = [
                ...ALL_INTERESTS.filter((i) => selSet.has(i.id)),
                ...ALL_INTERESTS.filter((i) => !selSet.has(i.id)),
              ];
              const visible = ordered.slice(0, 8);
              const moreCount = ALL_INTERESTS.length - visible.length;
              return (
                <>
                  {visible.map((it) => {
                    const Icon = it.icon;
                    const sel = selSet.has(it.id);
                    return (
                      <button
                        key={it.id}
                        onClick={() => {
                          const next = sel ? storedInterests.filter((x) => x !== it.id) : [...storedInterests, it.id];
                          setInterests(next);
                          flashSaved();
                        }}
                        className={`relative inline-flex items-center gap-1 px-3 h-8 rounded-full border text-[11px] font-bold transition-colors ${
                          sel ? 'border-accent text-accent-foreground' : 'border-border surface-2 text-foreground hover:border-accent/40'
                        }`}
                      >
                        {sel && (
                          <motion.span
                            layoutId={`profile-interest-${it.id}`}
                            className="absolute inset-0 rounded-full bg-gradient-accent"
                            transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                          />
                        )}
                        <Icon className="relative w-3 h-3" />
                        <span className="relative">{it.label}</span>
                      </button>
                    );
                  })}
                  {moreCount > 0 && (
                    <button
                      onClick={() => setEditingInterests(true)}
                      className="inline-flex items-center px-3 h-8 rounded-full border border-dashed border-border surface-2 text-[11px] font-bold text-muted-foreground hover:text-foreground hover:border-accent/40"
                    >
                      +{moreCount}
                    </button>
                  )}
                </>
              );
            })()}
          </div>
        </section>

        {/* Single Preferences CTA — full screen lives at /preferences */}
        <section>
          <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground mb-2">{t('profile.preferences')}</h2>
          <button
            onClick={() => navigate('/preferences')}
            className="w-full rounded-2xl border border-border surface-2 p-4 flex items-center justify-between hover:border-accent/40 transition-colors text-left"
          >
            <div className="flex-1 min-w-0">
              <p className="text-sm font-display font-bold text-foreground">{currentMoodLabel}</p>
              <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                {selectedInterests.length > 0 ? t('profile.interestsPicked', { n: selectedInterests.length }) : t('profile.noneYet')}
                {' · '}
                {t(`profile.transports.${transport}`)}
              </p>
            </div>
            <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 ml-3" />
          </button>

          {/* Language — explicit choice persists; default follows the device */}
          <div className="mt-2 w-full rounded-2xl border border-border surface-2 p-4 flex items-center justify-between">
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
        </section>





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
                  <div key={r.id + r.savedAt} className="rounded-2xl border border-border bg-card overflow-hidden">
                    <button onClick={() => { setCurrentRoute(r); navigate('/route'); }} className="w-full text-left p-3">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        {r.daypart && <span className="px-2 py-0.5 rounded-full bg-coral-light text-accent text-[9px] font-bold uppercase tracking-wider">{r.daypart}</span>}
                        <span className="text-[10px] text-muted-foreground">{new Date(r.savedAt).toLocaleDateString()}</span>
                      </div>
                      <h3 className="text-sm font-display font-bold text-foreground">{r.name}</h3>
                      <div className="flex items-center gap-3 text-[11px] text-muted-foreground mt-0.5">
                        <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{r.city}</span>
                        <span>{t('common.stops')}: {r.stops.length}</span>
                      </div>
                    </button>
                    <button onClick={() => removeSavedRoute(r.id)}
                      className="w-full px-3 py-1.5 text-[10px] text-muted-foreground hover:text-destructive transition-colors border-t border-border/50 flex items-center justify-center gap-1.5">
                      <Trash2 className="w-3 h-3" /> {t('common.remove')}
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
                        <Star className="w-2.5 h-2.5 fill-accent text-accent" />{p.rating}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </section>

        {/* Payment — card on file for scan-to-pay at partner venues */}
        <section className="space-y-2">
          <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-wider text-muted-foreground mb-2">Payment</h2>
          <div className="w-full p-3.5 rounded-xl border border-border surface-2 flex items-center gap-3">
            <QrCode className="w-4 h-4 text-accent shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground">
                {cardLast4 ? `Card ····${cardLast4}` : 'Scan-to-pay card'}
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {cardLast4
                  ? 'Show your passport QR at partner venues to pay — charged to this card.'
                  : 'Save a card once, then pay at partner venues by showing your passport QR.'}
              </p>
            </div>
            <button
              onClick={async () => {
                setCardBusy(true);
                const { createCardSetupSession, isNative } = await import('@/lib/billing');
                const res = await createCardSetupSession();
                setCardBusy(false);
                if (!res.url) { toast.error(res.error || 'Could not open card setup.'); return; }
                if (isNative()) {
                  // Native: open Stripe in the in-app browser (not window.location,
                  // which would navigate the whole app webview out to the website).
                  // When the sheet closes, the card is already saved by the webhook
                  // — refetch and confirm.
                  const { Browser } = await import('@capacitor/browser');
                  const sub = await Browser.addListener('browserFinished', async () => {
                    sub.remove();
                    setTimeout(async () => {
                      await refetchCard();
                      toast.success('Card saved — you can now scan-to-pay at partner venues 💳');
                    }, 1500);
                  });
                  await Browser.open({ url: res.url, presentationStyle: 'popover' });
                  return;
                }
                window.location.href = res.url;
              }}
              disabled={cardBusy}
              className="px-3 h-9 rounded-xl border border-accent/40 text-accent text-[12px] font-bold shrink-0"
            >
              {cardBusy ? '…' : cardLast4 ? 'Change' : 'Add card'}
            </button>
          </div>
        </section>

        {/* Account */}
        <section className="space-y-2">
          <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-wider text-muted-foreground mb-2">Data &amp; privacy</h2>
          <div className="w-full p-3.5 rounded-xl border border-border surface-2 flex items-center gap-3">
            <Shield className="w-4 h-4 text-accent shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground">Share anonymized trip insights</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">Helps Routte build city trends. Aggregate only — never your identity.</p>
            </div>
            <button
              onClick={toggleDataConsent}
              role="switch" aria-checked={!dataOptOut}
              className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${!dataOptOut ? 'bg-accent' : 'bg-secondary'}`}
            >
              <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${!dataOptOut ? 'translate-x-5' : ''}`} />
            </button>
          </div>
          <button onClick={() => navigate('/data-terms')} className="w-full flex items-center justify-between p-3 rounded-xl border border-border surface-2 text-left hover:border-accent/40 transition-colors">
            <span className="text-[13px] text-foreground">How we use data</span>
            <ChevronRight className="w-4 h-4 text-muted-foreground" />
          </button>
          <button onClick={() => setSupportOpen(true)} className="w-full flex items-center gap-2 p-3 rounded-xl border border-border surface-2 text-left hover:border-accent/40 transition-colors">
            <Headset className="w-4 h-4 text-accent shrink-0" />
            <span className="text-[13px] text-foreground flex-1">Contact support</span>
            <ChevronRight className="w-4 h-4 text-muted-foreground" />
          </button>
        </section>

        <section className="space-y-2">
          <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-wider text-muted-foreground mb-2">{t('profile.account')}</h2>
          {/* Language switcher removed — app is English-only */}
          {/* Admin back-office moved to a separate web app — not shown in the mobile app. */}
          <button onClick={handleLogout} className="w-full p-3 rounded-xl border border-destructive/40 text-destructive flex items-center justify-center gap-2 text-sm font-medium hover:bg-destructive/10 transition-colors">
            <LogOut className="w-4 h-4" /> {t('profile.signOut')}
          </button>
          <div className="flex items-center justify-center gap-4 pt-1">
            <button onClick={() => navigate('/privacy')} className="text-[12px] text-muted-foreground hover:text-foreground">Privacy Policy</button>
            <span className="text-border">·</span>
            <button onClick={() => navigate('/terms')} className="text-[12px] text-muted-foreground hover:text-foreground">Terms</button>
          </div>
          <button onClick={handleDeleteAccount} disabled={deleting} className="w-full p-2.5 text-[12px] text-muted-foreground hover:text-destructive transition-colors disabled:opacity-50">
            {deleting ? 'Deleting…' : 'Delete account'}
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
