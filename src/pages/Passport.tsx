import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import * as htmlToImage from 'html-to-image';
import confetti from 'canvas-confetti';
import { ArrowLeft, QrCode, Sparkles, Ticket, TrendingUp, MapPin, Users, ChevronRight, History, CalendarDays, Gift, Share2, Globe2, Download, X, Camera } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { track, reportError } from '@/lib/analytics';
import { haptic } from '@/lib/haptic';
import PassportQR from '@/components/PassportQR';
import PassportShareCard from '@/components/PassportShareCard';
import Shield from '@/components/Shield';
import CityStamp from '@/components/CityStamp';
import { getJourney, type JourneyCity } from '@/lib/journey';
import { uploadAvatar } from '@/lib/storage';
import {
  getTierInfo, getBadges, getStamps, getMemberPerks, TIER_META, type MemberPerk,
  type Tier, type Badge, type Stamp,
} from '@/lib/passport';
import { getActivity, type ActivityItem } from '@/lib/community';
import { getMyReferral, referralUrl, type Referral } from '@/lib/referral';
import { getPassportProgress, type PassportProgress } from '@/lib/passportGame';
import { shareContent } from '@/lib/share';

const Passport = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('Member');
  const [tier, setTier] = useState<Tier>('free');
  const [tierExpiresAt, setTierExpiresAt] = useState<number | null>(null);
  const [perks, setPerks] = useState<MemberPerk[]>([]);
  const [badges, setBadges] = useState<Badge[]>([]);
  const [stamps, setStamps] = useState<Stamp[]>([]);
  const [saved, setSaved] = useState(0);
  const [count, setCount] = useState(0);
  const [qrOpen, setQrOpen] = useState(false);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [referral, setReferral] = useState<Referral | null>(null);
  const [progress, setProgress] = useState<PassportProgress | null>(null);
  const [cities, setCities] = useState<JourneyCity[]>([]);
  const [shareOpen, setShareOpen] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const [uid, setUid] = useState('');
  const [avatar, setAvatar] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const avatarInput = useRef<HTMLInputElement>(null);

  // Post-checkout celebration.
  useEffect(() => {
    if (searchParams.get('upgraded') !== '1') return;
    haptic('success');
    toast.success('Welcome aboard — your upgrade is live! 🎉');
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
    const celebrate = (row: any) => {
      if (!row || row.status !== 'confirmed') return;
      const amt = Number(row.amount) || 0;
      haptic('success');
      confetti({ particleCount: 80, spread: 65, origin: { y: 0.4 }, colors: ['#f97316', '#fdba74', '#ffffff'] });
      toast.success(amt > 0 ? `You just saved ฿${amt.toLocaleString()} 🎉` : `${row.value_desc || 'Perk'} applied 🎉`);
      if (amt > 0) setSaved((s) => s + amt);
      setCount((c) => c + 1);
      setQrOpen(false);
      track('redemption_confirmed_realtime', { amount: amt });
    };
    const ch = supabase
      .channel(`redemptions:${uid}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'redemptions', filter: `user_id=eq.${uid}` }, (p) => celebrate(p.new))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'redemptions', filter: `user_id=eq.${uid}` }, (p) => celebrate(p.new))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
        const [prof, b, s, a, r, pg, j] = await Promise.all([
          supabase.from('profiles').select('display_name, avatar_url').eq('user_id', user.id).maybeSingle(),
          getBadges(user.id, t), getStamps(user.id), getActivity(user.id), getMyReferral(), getPassportProgress(), getJourney(user.id),
        ]);
        getMemberPerks().then(setPerks).catch(() => {});
        setName(prof.data?.display_name || user.email?.split('@')[0] || 'Member');
        setAvatar((prof.data as { avatar_url?: string } | null)?.avatar_url ?? null);
        setBadges(b);
        setStamps(s.stamps);
        setSaved(s.savedTotal);
        setCount(s.count);
        setActivity(a);
        setReferral(r);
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

  const invite = async () => {
    if (!referral) return;
    haptic('light');
    track('referral_shared', { code: referral.code });
    const ok = await shareContent({
      title: 'Join me on Routte',
      text: `Trips with a story + real travel perks. Use my invite code ${referral.code}`,
      url: referralUrl(referral.code),
    });
    if (ok) toast.success('Invite ready to share');
  };

  const pickAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !uid) return;
    setUploadingAvatar(true);
    try { setAvatar(await uploadAvatar(uid, file)); haptic('light'); toast.success('Photo updated'); }
    catch { toast.error('Upload failed'); }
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

  const sharePassport = async () => {
    haptic('medium');
    track('passport_shared', { tier, level: progress?.level });
    const blob = await renderCard();
    if (!blob) { toast.error('Could not render card'); return; }
    const file = new File([blob], `routte-passport.png`, { type: 'image/png' });
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.canShare?.({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: 'My Routte Passport',
          text: `Level ${progress?.level ?? 1} on Routte — travel with a story. https://routte.to`,
        });
        return;
      } catch {/* user cancelled */}
    }
    downloadCard(blob);
  };

  const downloadCard = async (precomputed?: Blob) => {
    const blob = precomputed || (await renderCard());
    if (!blob) { toast.error('Could not render card'); return; }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'routte-passport.png';
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Saved to device');
  };

  return (
    <div className="min-h-screen bg-background pb-28 md:pb-10">
      <div className="w-full max-w-2xl mx-auto md:px-8">
        {/* Header */}
        <header className="flex items-center gap-3 px-5 pt-4">
          <button
            onClick={() => navigate(-1)}
            className="w-9 h-9 -ml-1 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
            aria-label="Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex-1">
            <span className="text-lg font-logo text-foreground">ROUTTE</span>
            <p className="text-[10px] text-muted-foreground tracking-wider flex items-center gap-1.5 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
              <span className="text-accent font-medium">Passport</span>
            </p>
          </div>
          <button
            onClick={() => { haptic('light'); setShareOpen(true); }}
            className="w-9 h-9 flex items-center justify-center rounded-full border border-border surface-2 text-foreground hover:border-accent/40 transition-colors"
            aria-label="Share passport"
          >
            <Share2 className="w-4 h-4" />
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
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[10px] font-mono-data uppercase tracking-[0.28em] text-accent">Routte Passport</p>
                  <h1 className="text-2xl font-display font-bold text-foreground mt-2 flex items-center gap-2">
                    <span className="text-3xl">{meta.icon}</span> {meta.name}
                  </h1>
                  <p className="text-sm text-muted-foreground mt-0.5 italic">“{meta.blurb}”</p>
                </div>
                <input ref={avatarInput} type="file" accept="image/*" onChange={pickAvatar} className="hidden" />
                <button onClick={() => avatarInput.current?.click()} disabled={uploadingAvatar}
                  className="relative w-16 h-16 rounded-full shrink-0 overflow-hidden border-2 border-accent/50 bg-secondary flex items-center justify-center group"
                  aria-label="Change photo">
                  {avatar ? <img src={avatar} alt="" className="w-full h-full object-cover" />
                    : <span className="font-display font-bold text-lg text-muted-foreground">{name.slice(0, 2).toUpperCase()}</span>}
                  <span className="absolute inset-0 bg-foreground/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    {uploadingAvatar ? <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <Camera className="w-4 h-4 text-white" />}
                  </span>
                </button>
              </div>

              <p className="text-base font-display font-semibold text-foreground mt-5">{name}</p>

              {/* Show passport CTA */}
              <button
                onClick={openQr}
                className="mt-4 w-full h-14 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm shadow-lg shadow-accent/25 active:scale-[0.98] transition-transform flex items-center justify-center gap-2"
              >
                <QrCode className="w-5 h-5" /> Show my passport
              </button>

              {/* Trip Pass / subscription countdown */}
              {tierExpiresAt && (() => {
                const days = Math.ceil((tierExpiresAt - Date.now()) / 86400000);
                const soon = days <= 3;
                return (
                  <button
                    onClick={() => navigate('/upgrade')}
                    className={`mt-2 w-full h-10 rounded-xl border flex items-center justify-center gap-1.5 text-[12px] font-semibold transition-colors ${
                      soon ? 'border-accent/50 bg-accent/10 text-accent' : 'border-border surface-2 text-muted-foreground'
                    }`}
                  >
                    <CalendarDays className="w-3.5 h-3.5" />
                    {days <= 0 ? 'Your pass has ended — renew' : `${meta.name} · ${days} day${days > 1 ? 's' : ''} left${soon ? ' — tap to extend' : ''}`}
                  </button>
                );
              })()}
            </div>
          </motion.div>

          {/* Travel summary */}
          {progress && (
            <div className="grid grid-cols-3 rounded-2xl border border-border surface-2 divide-x divide-border/60 overflow-hidden">
              {[
                { v: progress.cities, l: 'cities' },
                { v: progress.trips, l: 'trips' },
                { v: progress.stamps, l: 'stamps' },
              ].map((s) => (
                <div key={s.l} className="p-3.5 text-center">
                  <p className="text-2xl font-display font-bold text-foreground tabular-nums">{s.v}</p>
                  <p className="text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground mt-0.5">{s.l}</p>
                </div>
              ))}
            </div>
          )}

          {/* City stamps — the passport gimmick */}
          {cities.length > 0 && (
            <section>
              <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground mb-2">
                Cities stamped · {cities.length}
              </h2>
              <div className="rounded-2xl border border-border p-3 bg-gradient-to-br from-amber-500/[0.06] to-transparent">
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-1">
                  {cities.map((c, i) => (
                    <CityStamp key={c.city} city={c.city} date={c.first} trips={c.trips} index={i} />
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* Travel map */}
          <button
            onClick={() => navigate('/journey')}
            className="w-full rounded-2xl border border-border surface-2 p-4 flex items-center gap-3 hover:border-accent/40 transition-colors text-left"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center shrink-0">
              <Globe2 className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-display font-bold text-foreground">Travel map</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">Every city, trip & stamp — where you've been.</p>
            </div>
            <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
          </button>

          {/* Savings — the headline number */}
          <div className="relative rounded-2xl overflow-hidden border border-accent/30 bg-gradient-to-br from-accent/15 to-transparent p-5">
            <div className="absolute inset-0 noise opacity-40" />
            <div className="relative flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5 text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent">
                  <TrendingUp className="w-3 h-3" /> Saved with Routte
                </div>
                <p className="text-[40px] leading-none font-display font-bold text-foreground mt-2 tabular-nums">฿{saved.toLocaleString()}</p>
                <p className="text-[11px] text-muted-foreground mt-2">
                  {count} {count === 1 ? 'perk' : 'perks'} scanned{cities.length ? ` · ${cities.length} ${cities.length === 1 ? 'city' : 'cities'}` : ''}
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
                <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground">Perks you can use</h2>
                <span className="text-[10px] font-mono-data text-muted-foreground">{perks.length}</span>
              </div>
              <div className="space-y-2">
                {perks.slice(0, 6).map((p) => {
                  const maps = p.placeId
                    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.poiName)}&query_place_id=${p.placeId}`
                    : (p.lat && p.lng ? `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}` : null);
                  return (
                    <a
                      key={p.dealId}
                      href={maps || undefined}
                      target={maps ? '_blank' : undefined} rel="noreferrer"
                      className="flex items-center gap-3 rounded-2xl border border-border surface-2 p-3 hover:border-accent/40 transition-colors"
                    >
                      <div className="w-9 h-9 rounded-xl bg-accent/10 text-accent flex items-center justify-center shrink-0">
                        <Gift className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-display font-semibold text-foreground truncate">{p.poiName}</p>
                        <p className="text-[11px] text-muted-foreground truncate">{p.title || 'Member perk'}{p.city ? ` · ${p.city}` : ''}</p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-coral-light text-accent text-[11px] font-bold whitespace-nowrap">{p.valueDesc}</span>
                    </a>
                  );
                })}
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground/70">Show your passport at these venues to redeem.</p>
            </section>
          )}

          {/* Badges — grouped by category */}
          <section>
            <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground mb-2">
              Your badges
            </h2>
            {loading ? (
              <div className="h-9 rounded-full bg-secondary/40 animate-pulse w-40" />
            ) : (
              <div className="space-y-3">
                {([
                  ['tier', 'Routte'],
                  ['community', 'Communities'],
                  ['corporate', 'Workplace'],
                ] as const).map(([src, label]) => {
                  const group = badges.filter((b) => b.source === src);
                  if (group.length === 0) return null;
                  return (
                    <div key={src}>
                      <p className="text-[9px] font-mono-data uppercase tracking-[0.2em] text-faint mb-1.5" style={{ color: 'hsl(var(--muted-foreground))', opacity: 0.7 }}>{label}</p>
                      <div className="flex flex-wrap gap-3">
                        {group.map((b) => (
                          <div key={b.id} className="flex flex-col items-center gap-1 w-11">
                            <Shield design={b.design as Record<string, unknown> | null} fallbackEmoji={b.icon} name={b.name} />
                            <span className="text-[9px] font-medium text-muted-foreground text-center leading-tight line-clamp-2">{b.name}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>


          {/* Communities entry */}
          <button
            onClick={() => navigate('/communities')}
            className="w-full rounded-2xl border border-border surface-2 p-4 flex items-center gap-3 hover:border-accent/40 transition-colors text-left"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-display font-bold text-foreground">Communities</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">Join to earn badges & unlock members-only perks.</p>
            </div>
            <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
          </button>

          {/* Meetups entry */}
          <button
            onClick={() => navigate('/events')}
            className="w-full rounded-2xl border border-border surface-2 p-4 flex items-center gap-3 hover:border-accent/40 transition-colors text-left"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center shrink-0">
              <CalendarDays className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-display font-bold text-foreground">Meetups</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">Events & meetups near you — some badge-only.</p>
            </div>
            <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
          </button>

          {/* Invite friends */}
          {referral && (
            <div className="rounded-2xl border border-border surface-2 p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center shrink-0">
                  <Gift className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-display font-bold text-foreground">Invite friends</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Code <span className="font-mono-data text-accent tracking-wider">{referral.code}</span>
                    {referral.count > 0 && <> · {referral.count} joined</>}
                  </p>
                </div>
                <button onClick={invite} className="shrink-0 px-4 h-9 rounded-full bg-gradient-accent text-accent-foreground text-[12px] font-bold flex items-center gap-1.5">
                  <Share2 className="w-3.5 h-3.5" /> Share
                </button>
              </div>
            </div>
          )}

          {/* Stamps */}
          <section>
            <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground mb-2">
              Recent perks
            </h2>
            {loading ? (
              <div className="space-y-2">
                {[0, 1].map((i) => <div key={i} className="h-14 rounded-2xl bg-secondary/40 animate-pulse" />)}
              </div>
            ) : stamps.length === 0 ? (
              <div className="text-center py-8 rounded-2xl border border-dashed border-border">
                <p className="text-xs text-muted-foreground">No stamps yet. Redeem a perk at a partner venue to start your collection.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {stamps.map((s) => (
                  <div key={s.id} className="rounded-2xl border border-border bg-card p-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-display font-semibold text-foreground truncate">{s.venue}</p>
                      <div className="flex items-center gap-2 text-[11px] text-muted-foreground mt-0.5">
                        {s.city && <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{s.city}</span>}
                        <span>{new Date(s.created_at).toLocaleDateString()}</span>
                      </div>
                    </div>
                    <span className="shrink-0 px-2.5 py-1 rounded-full bg-coral-light text-accent text-[11px] font-bold whitespace-nowrap">
                      {s.value_desc || 'perk'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* History / activity */}
          {!loading && activity.length > 0 && (
            <section>
              <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground mb-2 flex items-center gap-1.5">
                <History className="w-3 h-3" /> History
              </h2>
              <div className="rounded-2xl border border-border bg-card divide-y divide-border/50">
                {activity.slice(0, 8).map((a) => (
                  <div key={a.id} className="flex items-center gap-3 p-3">
                    <span className="text-lg leading-none">{a.icon}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-[13px] font-medium text-foreground truncate">{a.title}</p>
                      <p className="text-[10px] text-muted-foreground">{a.subtitle}</p>
                    </div>
                    <span className="text-[10px] text-muted-foreground font-mono-data shrink-0">
                      {new Date(a.at).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Upgrade teaser — free tier only */}
          {!loading && tier === 'free' && (
            <section className="rounded-3xl border border-accent/30 bg-gradient-to-br from-accent/10 to-transparent p-5">
              <div className="flex items-center gap-1.5 text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent">
                <Sparkles className="w-3 h-3" /> Founding member
              </div>
              <h3 className="text-base font-display font-bold text-foreground mt-2">Unlock the full perk network</h3>
              <p className="text-sm text-muted-foreground mt-1">
                {TIER_META.nomad.name} Passport ({TIER_META.nomad.price}) — unlimited routes, city guides, and every partner perk.
                A limited Founding cohort keeps VIP perks for life.
              </p>
              <button
                onClick={() => { haptic('light'); navigate('/upgrade'); }}
                className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-gradient-accent text-accent-foreground font-bold text-sm active:scale-[0.98] transition-transform"
              >
                See plans
              </button>
            </section>
          )}
        </div>
      </div>

      <PassportQR open={qrOpen} onClose={() => setQrOpen(false)} tierIcon={meta.icon} memberName={name} />

      {/* Share sheet */}
      {shareOpen && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }}
          className="fixed inset-0 z-50 bg-foreground/60 backdrop-blur-sm flex flex-col items-center justify-center p-5"
          onClick={() => setShareOpen(false)}
        >
          <button aria-label="Close share" className="absolute top-5 right-5 w-10 h-10 rounded-full bg-background/80 flex items-center justify-center text-foreground" onClick={() => setShareOpen(false)}>
            <X className="w-4 h-4" />
          </button>
          <motion.div initial={{ scale: 0.92, y: 20 }} animate={{ scale: 1, y: 0 }} onClick={(e) => e.stopPropagation()}>
            <PassportShareCard ref={cardRef} name={name} tier={tier} progress={progress} saved={saved} badges={badges} avatar={avatar} />
          </motion.div>
          <div className="mt-5 flex gap-2 w-full max-w-[360px]" onClick={(e) => e.stopPropagation()}>
            <button onClick={sharePassport} className="flex-1 h-12 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center justify-center gap-2 glow-accent">
              <Share2 className="w-4 h-4" /> Share
            </button>
            <button onClick={() => downloadCard()} className="flex-1 h-12 rounded-2xl bg-background text-foreground font-bold text-sm flex items-center justify-center gap-2 border border-border">
              <Download className="w-4 h-4" /> Save
            </button>
          </div>
        </motion.div>
      )}
    </div>
  );
};

export default Passport;
