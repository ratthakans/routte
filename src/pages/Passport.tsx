import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import * as htmlToImage from 'html-to-image';
import confetti from 'canvas-confetti';
import { Settings, QrCode, Sparkles, Ticket, TrendingUp, ChevronRight, CalendarDays, Gift, Share2, Download, X, Camera, MapPin, Pencil, Check, User, Navigation } from 'lucide-react';
import { realLocation } from '@/lib/cities';
import { chosenName } from '@/lib/memberName';
import { navigateTo } from '@/lib/openMaps';
import { categoryLabel } from '@/lib/labels';
import { supabase } from '@/integrations/supabase/client';
import { useRouteStore } from '@/stores/useRouteStore';
import { toast } from 'sonner';
import { track, reportError } from '@/lib/analytics';
import { haptic } from '@/lib/haptic';
import PassportQR from '@/components/PassportQR';
import PassportShareCard from '@/components/PassportShareCard';
import { REDEMPTION_EVENT } from '@/components/GlobalRedemptionWin';
import PayApprovalSheet, { type PendingCharge } from '@/components/PayApprovalSheet';
import { getJourney, type JourneyCity } from '@/lib/journey';
import { uploadAvatar } from '@/lib/storage';
import {
  getTierInfo, getBadges, getStamps, getMemberPerks, estimateSaved, TIER_META, type MemberPerk,
  type Tier, type Badge,
} from '@/lib/passport';
import { getPassportProgress, type PassportProgress } from '@/lib/passportGame';
import { isNative } from '@/lib/billing';
import { shareImage } from '@/lib/shareImage';

const Passport = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('Member');
  const [hasCustomName, setHasCustomName] = useState(true);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [tier, setTier] = useState<Tier>('free');
  const [tierExpiresAt, setTierExpiresAt] = useState<number | null>(null);
  const [perks, setPerks] = useState<MemberPerk[]>([]);
  const [badges, setBadges] = useState<Badge[]>([]);
  const [saved, setSaved] = useState(0);
  const savedRef = useRef(0);
  const seenRedemptions = useRef<Set<string>>(new Set());
  const [count, setCount] = useState(0);
  const [qrOpen, setQrOpen] = useState(false);
  const [showAllPerks, setShowAllPerks] = useState(false);
  // A perk opens here, in the app — it used to hand off to a Google Maps
  // search that listed the venue's competitors (with star ratings) instead.
  const [openPerk, setOpenPerk] = useState<MemberPerk | null>(null);
  const [progress, setProgress] = useState<PassportProgress | null>(null);
  const [cities, setCities] = useState<JourneyCity[]>([]);
  const [shareOpen, setShareOpen] = useState(false);
  const [pendingCharge, setPendingCharge] = useState<PendingCharge | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [uid, setUid] = useState('');
  const [avatar, setAvatar] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const avatarInput = useRef<HTMLInputElement>(null);

  // Post-checkout celebration.
  useEffect(() => {
    if (searchParams.get('upgraded') !== '1') return;
    haptic('success');
    toast.success(t('passport.welcomeAboard'));
    const colors = ['#f97316', '#fdba74', '#ffffff'];
    setTimeout(() => confetti({ particleCount: 90, spread: 70, origin: { y: 0.35 }, colors }), 250);
    track('upgrade_confirmed');
    searchParams.delete('upgraded');
    setSearchParams(searchParams, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Realtime: the instant a merchant confirms, celebrate on the member's phone.
  useEffect(() => {
    if (!uid) return;
    // The celebration itself — subscription, confetti and the share sheet —
    // is <GlobalRedemptionWin/> now, because a merchant can confirm a perk
    // while the member is anywhere. This screen only keeps its own numbers in
    // step when that happens to fire while it is open.
    const onConfirmed = (e: Event) => {
      const { amount = 0, totalSaved } = (e as CustomEvent).detail ?? {};
      if (typeof totalSaved === 'number') { savedRef.current = totalSaved; setSaved(totalSaved); }
      else if (amount > 0) { savedRef.current += amount; setSaved(savedRef.current); }
      setCount((c) => c + 1);
    };
    window.addEventListener(REDEMPTION_EVENT, onConfirmed);
    return () => window.removeEventListener(REDEMPTION_EVENT, onConfirmed);
  }, [uid]);

  useEffect(() => {
    track('passport_opened');
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { navigate('/auth'); return; }
      setUid(user.id);

      try {
        const info = await getTierInfo(user.id);
        const t = info.tier;
        setTier(t);
        setTierExpiresAt(info.expiresAt);
        const [prof, b, s, pg, j] = await Promise.all([
          supabase.from('profiles').select('display_name, avatar_url').eq('user_id', user.id).maybeSingle(),
          getBadges(user.id, t), getStamps(user.id), getPassportProgress(), getJourney(user.id),
        ]);
        // Perks where the member is, not the whole network (which includes the
        // App Review demo venue in "Test City").
        // Always the real city: perks are real venues, never the sample catalogue.
        getMemberPerks(realLocation(useRouteStore.getState().lastLocation).split(',')[0].trim()).then(setPerks).catch(() => {});
        // A signup trigger pre-fills display_name with the email local-part, so
        // treat a name that still equals the email prefix as "not set yet" —
        // that's what surfaces the inviting "Add your name" instead of a raw
        // "newpass+453…" headline.
        const chosen = chosenName(prof.data?.display_name, user.email);
        setName(chosen || '');
        setHasCustomName(!!chosen);
        setAvatar((prof.data as { avatar_url?: string } | null)?.avatar_url ?? null);
        setBadges(b);
        setSaved(s.savedTotal);
        savedRef.current = s.savedTotal;
        setCount(s.count);
        setProgress(pg);
        setCities(j.cities);
      } catch (e) {
        // Transient/backend error — surfaced to telemetry so ฿0 isn't mistaken
        // for a genuine new user.
        reportError('passport_load', e);
      } finally {
        setLoading(false);
      }
    })();
  }, [navigate]);

  const meta = TIER_META[tier];

  const openQr = () => {
    haptic('medium');
    track('passport_qr_shown', { tier });
    setQrOpen(true);
  };

  const startEditName = () => { setNameDraft(hasCustomName ? name : ''); setEditingName(true); };
  const saveName = async () => {
    const next = nameDraft.trim().slice(0, 40);
    setEditingName(false);
    if (!next || next === name) return;
    setName(next);
    setHasCustomName(true);
    if (uid) {
      // upsert, not update — a user whose profiles row predates the signup
      // trigger has no row, so update() would silently write nothing.
      try { await supabase.from('profiles').upsert({ user_id: uid, display_name: next }, { onConflict: 'user_id' }); haptic('light'); }
      catch { /* best-effort */ }
    }
  };

  const pickAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !uid) return;
    setUploadingAvatar(true);
    try { setAvatar(await uploadAvatar(uid, file)); haptic('light'); toast.success(t('passport.photoUpdated')); }
    catch { toast.error(t('passport.photoUploadFailed')); }
    finally { setUploadingAvatar(false); }
  };

  const renderCard = async (): Promise<Blob | null> => {
    if (!cardRef.current) return null;
    try {
      const dataUrl = await htmlToImage.toPng(cardRef.current, { pixelRatio: 2, cacheBust: true });
      const res = await fetch(dataUrl);
      return await res.blob();
    } catch (e) {
      console.error('render passport card failed', e);
      return null;
    }
  };

  // Same story as the trip recap — the old pair of buttons both dead-ended in
  // WKWebView and said "saved" regardless. See src/lib/shareImage.ts.
  const [sharing, setSharing] = useState(false);
  const sharePassport = async () => {
    if (sharing) return;
    haptic('medium');
    setSharing(true);
    try {
      const blob = await renderCard();
      if (!blob) { toast.error(t('passport.couldNotRender')); return; }
      const res = await shareImage({
        blob,
        filename: 'routte-passport.png',
        title: t('passport.shareTitle'),
        text: t('passport.shareText', { level: progress?.level ?? 1 }),
      });
      if (res === 'failed') { toast.error(t('passport.couldNotRender')); return; }
      if (res === 'cancelled') return;
      track('passport_shared', { tier, level: progress?.level });
      if (res === 'downloaded') toast.success(t('passport.savedToDevice'));
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="min-h-screen bg-background pb-[calc(7.5rem+env(safe-area-inset-bottom))] md:pb-24">
      <div className="w-full max-w-2xl mx-auto md:px-8">
        {/* Header */}
        {/* The Passport is a tab now (it took over "You"), so no back arrow —
            account, saved trips and settings sit one tap away behind the gear. */}
        <header className="flex items-center gap-2 px-5 pt-4">
          <div className="flex-1">
            <span className="text-lg font-logo text-foreground">ROUTTE</span>
            <p className="text-[10px] text-muted-foreground tracking-wider flex items-center gap-1.5 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
              <span className="text-accent font-medium">{t('passport.label')}</span>
            </p>
          </div>
          <button
            onClick={() => { haptic('light'); setShareOpen(true); }}
            className="w-9 h-9 flex items-center justify-center rounded-full border border-border surface-2 text-foreground hover:border-accent/40 transition-colors"
            aria-label={t('passport.sharePassport')}
          >
            <Share2 className="w-4 h-4" />
          </button>
          <button
            onClick={() => navigate('/profile')}
            className="w-9 h-9 flex items-center justify-center rounded-full border border-border surface-2 text-foreground hover:border-accent/40 transition-colors"
            aria-label={t('profile.account')}
          >
            <Settings className="w-4 h-4" />
          </button>
        </header>

        <div className="px-5 pt-4 space-y-5">
          {/* Passport card */}
          <motion.div
            initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}
            className="relative rounded-3xl overflow-hidden border border-border shadow-elevated"
          >
            <div className="absolute inset-0 bg-gradient-to-br from-accent/25 via-background to-background" />
            <div className="absolute inset-0 noise opacity-60" />
            <div className="relative p-6">
              <p className="text-[10px] font-mono-data uppercase tracking-[0.28em] text-accent">{t('passport.cardEyebrow')}</p>

              {/* Identity-first: the member IS the headline. Tier lives in ONE
                  chip (with its countdown) instead of a giant tier headline +
                  tagline + separate full-width countdown button. */}
              <div className="flex items-center gap-4 mt-4">
                <input ref={avatarInput} type="file" accept="image/*" onChange={pickAvatar} className="hidden" />
                <button onClick={() => avatarInput.current?.click()} disabled={uploadingAvatar}
                  className="relative w-16 h-16 rounded-full shrink-0 overflow-hidden border-2 border-accent/50 bg-secondary flex items-center justify-center group"
                  aria-label={t('passport.changePhoto')}>
                  {avatar ? <img src={avatar} alt="" className="w-full h-full object-cover" />
                    : hasCustomName
                      ? <span className="font-display font-bold text-lg text-muted-foreground">{name.slice(0, 2).toUpperCase()}</span>
                      : <User className="w-6 h-6 text-muted-foreground" />}
                  <span className="absolute inset-0 bg-foreground/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    {uploadingAvatar ? <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <Camera className="w-4 h-4 text-white" />}
                  </span>
                </button>
                <div className="min-w-0 flex-1">
                  {editingName ? (
                    <div className="flex items-center gap-2">
                      <input
                        autoFocus value={nameDraft} maxLength={40}
                        onChange={(e) => setNameDraft(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') saveName(); if (e.key === 'Escape') setEditingName(false); }}
                        placeholder={t('passport.addName')}
                        className="flex-1 min-w-0 bg-transparent border-b border-accent/50 text-2xl font-display font-bold text-foreground focus:outline-none placeholder:text-muted-foreground/50"
                      />
                      <button onClick={saveName} aria-label={t('passport.saveNameAria')} className="w-8 h-8 rounded-full bg-gradient-accent text-accent-foreground flex items-center justify-center shrink-0"><Check className="w-4 h-4" /></button>
                    </div>
                  ) : (
                    <button onClick={startEditName} className="flex items-center gap-2 max-w-full group">
                      <h1 className={`text-2xl font-display font-bold truncate leading-tight ${hasCustomName ? 'text-foreground' : 'text-muted-foreground'}`}>
                        {hasCustomName ? name : t('passport.addName')}
                      </h1>
                      <Pencil className="w-3.5 h-3.5 text-muted-foreground shrink-0 opacity-60 group-hover:opacity-100" />
                    </button>
                  )}
                  {(() => {
                    const days = tierExpiresAt ? Math.ceil((tierExpiresAt - Date.now()) / 86400000) : null;
                    const soon = days !== null && days <= 3;
                    return (
                      <button
                        onClick={() => navigate('/upgrade')}
                        className={`mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold transition-colors ${
                          soon ? 'border-accent/60 bg-accent/15 text-accent' : 'border-accent/30 bg-accent/10 text-foreground'
                        }`}
                      >
                        <span>{meta.icon}</span> {meta.name}
                        {days !== null && (
                          <span className={soon ? '' : 'text-muted-foreground font-semibold'}>
                            · {days <= 0 ? t('passport.ended') : `${t('passport.daysLeft', { n: days })}${soon ? ` ${t('passport.extend')}` : ''}`}
                          </span>
                        )}
                      </button>
                    );
                  })()}
                </div>
              </div>

              {/* Show passport CTA */}
              <button
                onClick={openQr}
                className="mt-5 w-full h-14 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm shadow-lg shadow-accent/25 active:scale-[0.98] transition-transform flex items-center justify-center gap-2"
              >
                <QrCode className="w-5 h-5" /> {t('passport.showMy')}
              </button>
            </div>
          </motion.div>

          {/* Savings — the headline number */}
          <div className="relative rounded-2xl overflow-hidden border border-accent/30 bg-gradient-to-br from-accent/15 to-transparent p-5">
            <div className="absolute inset-0 noise opacity-40" />
            <div className="relative flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5 text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent">
                  <TrendingUp className="w-3 h-3" /> {t('passport.savedWith')}
                </div>
                <p className="text-[40px] leading-none font-display font-bold text-foreground mt-2 tabular-nums">฿{saved.toLocaleString()}</p>
                <p className="text-[11px] text-muted-foreground mt-2">
                  {count > 0
                    ? `${t('passport.perksScanned', { count })}${cities.length ? ` · ${t('passport.city', { count: cities.length })}` : ''}`
                    : t('passport.savedEmpty')}
                </p>
              </div>
              <div className="w-14 h-14 rounded-2xl bg-gradient-accent text-accent-foreground flex items-center justify-center shrink-0 shadow-lg shadow-accent/25">
                <Ticket className="w-6 h-6" />
              </div>
            </div>
          </div>

          {/* Perks you can use — closes the discovery gap (where to redeem) */}
          {perks.length > 0 && (
            <section>
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground">{t('passport.perksTitle')}</h2>
                {perks.some((p) => p.lat && p.lng) ? (
                  <button onClick={() => navigate('/perks-map')}
                    className="inline-flex items-center gap-1 text-[10px] font-mono-data font-bold uppercase tracking-[0.16em] text-accent">
                    <MapPin className="w-3 h-3" /> {t('passport.map')}
                  </button>
                ) : (
                  <span className="text-[10px] font-mono-data text-muted-foreground">{perks.length}</span>
                )}
              </div>
              <div className="space-y-2">
                {(showAllPerks ? perks : perks.slice(0, 3)).map((p) => {
                  const maps = p.lat != null && p.lng != null;
                  const inner = (
                    <>
                      <div className="w-9 h-9 rounded-xl bg-accent/10 text-accent flex items-center justify-center shrink-0">
                        <Gift className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-display font-semibold text-foreground truncate">{p.poiName}</p>
                        <p className="text-[11px] text-muted-foreground truncate">{p.title || t('merchant.common.memberPerk')}{p.city ? ` · ${p.city}` : ''}</p>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className="px-2.5 py-1 rounded-full bg-coral-light text-accent text-[11px] font-bold whitespace-nowrap">{p.valueDesc}</span>
                        {maps && (
                          <span className="inline-flex items-center gap-0.5 text-[9px] font-mono-data uppercase tracking-wider text-muted-foreground">
                            <MapPin className="w-2.5 h-2.5" /> {t('passport.map')}
                          </span>
                        )}
                      </div>
                    </>
                  );
                  // Every perk opens its own sheet: what it is, how to use it.
                  return (
                    <button
                      key={p.dealId}
                      type="button"
                      onClick={() => { haptic('light'); setOpenPerk(p); }}
                      className="w-full text-left flex items-center gap-3 rounded-2xl border border-border surface-2 p-3 hover:border-accent/40 transition-colors"
                    >
                      {inner}
                    </button>
                  );
                })}
              </div>
              {perks.length > 3 && (
                <button
                  onClick={() => { haptic('light'); setShowAllPerks((v) => !v); }}
                  className="mt-2 w-full h-9 rounded-xl border border-border surface-2 text-[11px] font-bold text-muted-foreground hover:text-foreground hover:border-accent/40 transition-colors"
                >
                  {showAllPerks ? t('passport.showLess') : t('passport.showAllPerks', { count: perks.length })}
                </button>
              )}
            </section>
          )}

          {/* Badges — grouped by category */}
          <section>
            <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground mb-2">
              {t('passport.badgesTitle')}
            </h2>
            {loading ? (
              <div className="h-9 rounded-full skeleton w-40" />
            ) : (
              <div className="space-y-3">
                {([
                  ['tier', t('passport.groupRoutte')],
                  ['corporate', t('passport.groupWorkplace')],
                ] as const).map(([src, label]) => {
                  const group = badges.filter((b) => b.source === src);
                  if (group.length === 0) return null;
                  return (
                    <div key={src}>
                      <p className="text-[9px] font-mono-data uppercase tracking-[0.2em] text-faint mb-1.5" style={{ color: 'hsl(var(--muted-foreground))', opacity: 0.7 }}>{label}</p>
                      <div className="flex flex-wrap gap-2">
                        {group.map((b) => {
                          const design = (b.design || {}) as Record<string, string>;
                          const color = design.color || '#f97316';
                          return (
                            <span key={b.id} className="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full surface-2 border border-border">
                              {/* small emblem disc + Meta-style verified tick */}
                              <span className="relative w-6 h-6 rounded-full flex items-center justify-center text-[13px] leading-none shrink-0"
                                style={{ backgroundColor: `${color}22`, boxShadow: `inset 0 0 0 1px ${color}55` }}>
                                {design.emblem || b.icon}
                                <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-accent flex items-center justify-center ring-2 ring-background">
                                  <Check className="w-2 h-2 text-accent-foreground" strokeWidth={3.5} />
                                </span>
                              </span>
                              <span className="text-[11px] font-semibold text-foreground truncate max-w-[120px]">{b.name}</span>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Upgrade teaser — free tier only. It used to be web-only: back when
              the app could not sell on iOS, a card quoting a monthly price was
              exactly what App Review cited under 3.1.1. Now that Pro is sold
              through In-App Purchase, hiding it caused the opposite rejection —
              2.1(b), "we cannot locate the In-App Purchases within the app".
              On device the price is left out and StoreKit's own is shown on the
              plan screen, because Apple's number differs per storefront. */}
          {!loading && tier === 'free' && (
            <section className="rounded-3xl border border-accent/30 bg-gradient-to-br from-accent/10 to-transparent p-5">
              <div className="flex items-center gap-1.5 text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent">
                <Sparkles className="w-3 h-3" /> {t('passport.upgradeEyebrow')}
              </div>
              <h3 className="text-base font-display font-bold text-foreground mt-2">{t('passport.upgradeTitle')}</h3>
              <p className="text-sm text-muted-foreground mt-1">
                {isNative()
                  ? t('passport.upgradeTeaserBodyNative')
                  : t('passport.upgradeTeaserBody', { name: TIER_META.pro.name, price: TIER_META.pro.price })}
              </p>
              <button
                onClick={() => { haptic('light'); navigate('/upgrade'); }}
                className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-gradient-accent text-accent-foreground font-bold text-sm active:scale-[0.98] transition-transform"
              >
                {t('passport.upgradeCta')}
              </button>
            </section>
          )}
        </div>
      </div>

      <PassportQR open={qrOpen} onClose={() => setQrOpen(false)} tierIcon={meta.icon} memberName={hasCustomName ? name : ''} />

      {/* Perk — what it is and how to use it, without leaving the app */}
      {openPerk && (
        <div className="fixed inset-0 z-50 bg-foreground/40 backdrop-blur-sm flex items-end md:items-center justify-center" onClick={() => setOpenPerk(null)}>
          <motion.div
            initial={{ y: '100%' }} animate={{ y: 0 }} transition={{ type: 'tween', duration: 0.22 }}
            className="w-full max-w-lg bg-card rounded-t-3xl md:rounded-3xl p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4"
            onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={openPerk.poiName}
          >
            <div className="flex justify-center"><div className="w-10 h-1 rounded-full bg-border" /></div>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-mono-data font-bold uppercase tracking-[0.2em] text-accent">{t('passport.perkEyebrow')}</p>
                <h2 className="text-lg font-display font-bold text-foreground mt-0.5">{openPerk.poiName}</h2>
                {openPerk.category && <p className="text-[12px] text-muted-foreground">{categoryLabel(openPerk.category)}</p>}
              </div>
              <span className="px-3 py-1.5 rounded-full bg-coral-light text-accent text-sm font-bold whitespace-nowrap">{openPerk.valueDesc}</span>
            </div>
            {openPerk.title && <p className="text-sm text-foreground">{openPerk.title}</p>}
            <ol className="space-y-1.5 text-[13px] text-foreground/90 list-decimal pl-5">
              <li>{t('passport.perkStep1')}</li>
              <li>{t('passport.perkStep2')}</li>
            </ol>
            {tier === 'free' && <p className="text-[11px] text-muted-foreground">{t('passport.perkFreeLimit')}</p>}
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => { setOpenPerk(null); setQrOpen(true); }}
                className="h-12 rounded-xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center justify-center gap-1.5">
                <QrCode className="w-4 h-4" /> {t('passport.showMy')}
              </button>
              {openPerk.lat != null && openPerk.lng != null ? (
                <button onClick={() => navigateTo({ lat: openPerk.lat, lng: openPerk.lng, label: openPerk.poiName })}
                  className="h-12 rounded-xl border border-border surface-2 text-foreground font-medium text-sm flex items-center justify-center gap-1.5">
                  <Navigation className="w-4 h-4" /> {t('stop.navigate')}
                </button>
              ) : (
                <button onClick={() => setOpenPerk(null)} className="h-12 rounded-xl border border-border surface-2 text-foreground font-medium text-sm">{t('common.close')}</button>
              )}
            </div>
          </motion.div>
        </div>
      )}



      {/* Share sheet */}
      {shareOpen && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }}
          className="fixed inset-0 z-50 bg-foreground/60 backdrop-blur-sm flex flex-col items-center justify-center p-5"
          onClick={() => setShareOpen(false)}
        >
          <button aria-label={t('common.close')} className="absolute top-5 right-5 w-10 h-10 rounded-full bg-background/80 flex items-center justify-center text-foreground" onClick={() => setShareOpen(false)}>
            <X className="w-4 h-4" />
          </button>
          <motion.div initial={{ scale: 0.92, y: 20 }} animate={{ scale: 1, y: 0 }} onClick={(e) => e.stopPropagation()}>
            <PassportShareCard ref={cardRef} name={hasCustomName ? name : ''} tier={tier} progress={progress} saved={saved} badges={badges} avatar={avatar} />
          </motion.div>
          <div className="mt-5 flex gap-2 w-full max-w-[360px]" onClick={(e) => e.stopPropagation()}>
            <button onClick={sharePassport} disabled={sharing} className="flex-1 h-12 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center justify-center gap-2 glow-accent disabled:opacity-60">
              {isNative() ? <Share2 className="w-4 h-4" /> : <Download className="w-4 h-4" />}
              {sharing ? '…' : isNative() ? t('passport.share') : `${t('passport.share')} / ${t('common.save')}`}
            </button>
          </div>
        </motion.div>
      )}
    </div>
  );
};

export default Passport;
