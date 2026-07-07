import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  LogOut, Check, Shield, ChevronRight, Trophy,
  Flame, Sun, BookOpen, Heart, MapPin, Trash2, Bookmark, Star, Bell, QrCode,
  Users, CalendarDays,
} from 'lucide-react';
import { useRouteStore } from '@/stores/useRouteStore';
import { useTheme } from '@/hooks/useTheme';

import { supabase } from '@/integrations/supabase/client';
import { syncProfileFromStore } from '@/hooks/useAuthSession';
import InterestsSheet, { ALL_INTERESTS } from '@/components/InterestsSheet';
import { getStopImage } from '@/lib/stopImages';
import { handleImgFallback } from '@/lib/imgFallback';
import heroProfile from '@/assets/hero-home.webp';


const moodDefs = [
  { id: 'energetic', icon: Flame },
  { id: 'calm', icon: Sun },
  { id: 'cultural', icon: BookOpen },
  { id: 'romantic', icon: Heart },
];


const Profile = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const {
    interests: storedInterests, setInterests, mood, setMood, transport, setTransport, energy, setEnergy,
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
  const [showMood, setShowMood] = useState(false);
  const [dataOptOut, setDataOptOut] = useState(false);

  const currentMoodLabel = mood ? t(`onboarding.moods.${mood}`) : t('profile.pickVibe');


  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setUserEmail(user.email ?? null);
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
  const sortedRoutes = [...savedRoutes].sort((a, b) => (b.savedAt || '').localeCompare(a.savedAt || ''));

  return (
    <div className="min-h-screen flex flex-col bg-background pb-24 md:pb-8">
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

      {/* HERO — image + chips only (no heading) */}
      <motion.div
        initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}
        className="relative mx-5 mt-4 rounded-3xl overflow-hidden shadow-elevated shrink-0"
        style={{ height: 'min(20vh, 160px)' }}
      >
        <img src={heroProfile} alt="" className="absolute inset-0 w-full h-full object-cover"  loading="lazy" decoding="async" />
        <div className="absolute inset-0 bg-gradient-to-t from-background/80 via-background/30 to-transparent" />
        <div className="absolute inset-0 noise" />

        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          {streak > 0 && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full glass-strong text-foreground text-[11px] font-semibold">
              <Flame className="w-3 h-3 text-accent" />
              {t('profile.dayStreak', { n: streak })}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full glass-strong text-foreground text-[11px] font-semibold ml-auto">
            <Trophy className="w-3 h-3 text-accent" />
            {t('profile.tripsCount', { n: completedTrips })}
          </span>
        </div>

        <div className="absolute bottom-3 left-4 right-4 flex items-center gap-3 text-[11px] font-mono-data text-foreground/90">
          <span className="flex items-center gap-1"><Flame className="w-3 h-3 text-accent" /><span className="font-bold">{streak}</span>d</span>
          <span className="opacity-40">·</span>
          <span className="flex items-center gap-1"><Trophy className="w-3 h-3 text-accent" /><span className="font-bold">{completedTrips}</span> {t('common.trips')}</span>
          <span className="opacity-40">·</span>
          <span className="flex items-center gap-1"><Heart className="w-3 h-3 text-accent" /><span className="font-bold">{wishlist.length}</span> {t('common.saved')}</span>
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
            <p className="text-[11px] text-muted-foreground mt-0.5">Your badges, stamps & perks — show it to redeem.</p>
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

      {/* Mood sheet */}
      <AnimatePresence>
        {showMood && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-foreground/40 backdrop-blur-sm flex items-end md:items-center justify-center"
            onClick={() => setShowMood(false)}
          >
            <motion.div
              initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
              transition={{ type: 'tween', duration: 0.25 }}
              className="w-full max-w-lg md:max-w-xl bg-card rounded-t-3xl md:rounded-3xl md:my-8 p-5 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-center"><div className="w-10 h-1 rounded-full bg-border" /></div>
              <h3 className="text-sm font-display font-bold text-foreground">{t('profile.pickMood')}</h3>
              <div className="grid grid-cols-2 gap-2">
                {moodDefs.map((m) => {
                  const Icon = m.icon;
                  const sel = mood === m.id;
                  return (
                    <button
                      key={m.id}
                      onClick={() => { setMood(sel ? null : m.id); flashSaved(); setShowMood(false); }}
                      className={`relative h-16 rounded-2xl flex items-center justify-center gap-2 text-sm font-bold transition-colors ${sel ? 'text-accent-foreground' : 'text-foreground hover:text-foreground'}`}
                    >
                      {sel && <motion.span layoutId="profile-mood-pill" className="absolute inset-0 rounded-2xl bg-gradient-accent" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
                      {!sel && <span className="absolute inset-0 rounded-2xl surface-2 border border-border" />}
                      <Icon className="relative w-4 h-4" />
                      <span className="relative">{t(`onboarding.moods.${m.id}`)}</span>
                    </button>
                  );
                })}
              </div>

            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      </div>
    </div>
  );
};

export default Profile;
