import { useState, useEffect, useRef, useId } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { setLanguage, setDefaultLanguage } from '@/i18n';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import {
  MapPin, ArrowRight, Apple, Play, ChevronRight, Check, Loader2, Store, Radio, BookOpen,
  Clock, User, Plus, Equal, Footprints, Navigation, Users, Sparkles, ArrowUp, Wrench,
} from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { getStoredRef, captureRef } from '@/lib/referral';
import { track } from '@/lib/analytics';
import PageMeta from '@/components/seo/PageMeta';
// Real photographs of Chiang Mai (CC0 / public domain, the same set as the
// launch keynote; credits on /how-routte-chooses). They replaced generated
// images whose shop signs carried made-up Thai, and an elephant-camp tile.
import heroImg from '@/assets/landing/lanterns.webp';
import phChedi from '@/assets/landing/chedi.webp';
import phPalm from '@/assets/landing/palm.webp';
import phPotter from '@/assets/landing/potter.webp';
import phHands from '@/assets/landing/hands.webp';
import phCart from '@/assets/landing/cart.webp';
import phKids from '@/assets/landing/kids.webp';
import phDog from '@/assets/landing/dog.webp';
import phScript from '@/assets/landing/script.webp';
// Small thumbnails inside the sample Routte card only.
import expFood from '@/assets/stop-food.webp';
import expCoffee from '@/assets/stop-coffee.webp';
import expMarket from '@/assets/stop-market.webp';
import expViewpoint from '@/assets/stop-viewpoint.webp';

/** Android is still unreleased, so that half of the download band keeps a waitlist. */
const WaitlistForm = () => {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const emailId = useId();

  const submit = async () => {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { toast.error(t('landing.download.invalidEmail')); return; }
    setBusy(true);
    captureRef(window.location.search);
    const platform = /iPhone|iPad|iPod/i.test(navigator.userAgent) ? 'ios'
      : /Android/i.test(navigator.userAgent) ? 'android' : 'web';
    const { data, error } = await (supabase.rpc as any)('join_waitlist', { p_email: email, p_platform: platform, p_ref: getStoredRef() || null });
    setBusy(false);
    if (error || !data?.ok) { toast.error(t('landing.download.failed')); return; }
    setDone(true);
  };

  if (done) return (
    <div className="mt-6 inline-flex items-center gap-2 h-12 px-5 rounded-2xl border border-accent/40 bg-accent/10 text-accent font-semibold text-sm">
      <Check className="w-4 h-4" /> {t('landing.download.done')}
    </div>
  );

  return (
    <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-2 max-w-md mx-auto">
      <label htmlFor={emailId} className="sr-only">{t('landing.download.email')}</label>
      <input
        id={emailId} autoComplete="email"
        value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder={t('landing.download.email')}
        onKeyDown={(e) => e.key === 'Enter' && submit()}
        className="w-full sm:flex-1 h-12 px-4 rounded-2xl border border-border surface-2 text-sm text-foreground outline-none focus:border-accent"
      />
      <button onClick={submit} disabled={busy}
        className="w-full sm:w-auto h-12 px-6 rounded-2xl border border-border surface-2 text-foreground font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60">
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null} {t('landing.download.notify')}
      </button>
    </div>
  );
};

/**
 * Routte 100 — the founding explorers. Signs up through join_early_access()
 * (rate limited, same answer for a new or a known address, so it can't be used
 * to test emails). If that call fails outright — e.g. before the function is
 * deployed — it falls back to the general waitlist tagged 'routte100', so
 * nobody who signs up in the meantime is lost.
 */
const Routte100Form = () => {
  const { t } = useTranslation();
  const [form, setForm] = useState({ name: '', email: '', city: 'Chiang Mai', why: '' });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<'new' | 'already' | null>(null);
  const fid = useId();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = form.email.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { toast.error(t('landing.download.invalidEmail')); return; }
    setBusy(true);
    const { data, error } = await (supabase.rpc as any)('join_early_access', {
      p_email: email,
      p_name: form.name.trim() || null,
      p_city: form.city.trim() || null,
      p_why: form.why.trim() || null,
      p_source: 'routte.to',
    });
    if (!error && data?.ok) {
      setBusy(false);
      track('early_access_signup', { via: 'early_access' });
      setDone('new');
      return;
    }
    if (!error && data?.reason === 'rate_limited') {
      setBusy(false); toast.error(t('landing.download.failed')); return;
    }
    const { data: d2, error: e2 } = await (supabase.rpc as any)('join_waitlist', { p_email: email, p_platform: 'web', p_ref: 'routte100' });
    setBusy(false);
    if (e2 || !d2?.ok) { toast.error(t('landing.download.failed')); return; }
    track('early_access_signup', { via: 'waitlist' });
    setDone('new');
  };

  if (done) return (
    <div className="rounded-2xl border border-accent/40 bg-accent/10 p-5 text-sm text-foreground">
      <p className="font-display font-bold flex items-center gap-2"><Check className="w-4 h-4 text-accent" /> {done === 'already' ? t('landing.r100.already') : t('landing.r100.done')}</p>
      <p className="mt-1 text-muted-foreground">{t('landing.r100.doneSub')}</p>
    </div>
  );

  const input = 'w-full h-12 px-4 rounded-2xl border border-border surface-2 text-sm text-foreground outline-none focus:border-accent';
  return (
    <form onSubmit={submit} className="space-y-2.5">
      <div className="grid sm:grid-cols-2 gap-2.5">
        <label htmlFor={`${fid}-name`} className="sr-only">{t('landing.r100.name')}</label>
        <input id={`${fid}-name`} autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t('landing.r100.name')} maxLength={120} className={input} />
        <label htmlFor={`${fid}-email`} className="sr-only">{t('landing.download.email')}</label>
        <input id={`${fid}-email`} autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} type="email" required placeholder={t('landing.download.email')} maxLength={254} className={input} />
      </div>
      <label htmlFor={`${fid}-city`} className="sr-only">{t('landing.r100.city')}</label>
      <input id={`${fid}-city`} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder={t('landing.r100.city')} maxLength={80} className={input} />
      <label htmlFor={`${fid}-why`} className="sr-only">{t('landing.r100.why')}</label>
      <textarea id={`${fid}-why`} value={form.why} onChange={(e) => setForm({ ...form, why: e.target.value })} placeholder={t('landing.r100.why')} maxLength={500} rows={3}
        className="w-full px-4 py-3 rounded-2xl border border-border surface-2 text-sm text-foreground outline-none focus:border-accent resize-none" />
      <button type="submit" disabled={busy}
        className="w-full h-[52px] rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center justify-center gap-2 glow-accent active:scale-[0.99] transition-transform disabled:opacity-60">
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Users className="w-4 h-4" />} {t('landing.r100.cta')}
      </button>
    </form>
  );
};

const BUSINESS = 'https://partner.routte.to';
// The App Store still carries 1.0 from August, written before the current
// direction. Until the new version is live there, the site sends people to
// Routte 100 instead of to a download that isn't what the page describes.
// Flip to true once 1.0.1 is approved and released.
const APP_STORE_READY = false;
const APP_STORE = 'https://apps.apple.com/th/app/routte-trips-with-a-story/id6792790230';

const EXPERIENCES = [
  { img: phPotter, id: 'potter' }, { img: phChedi, id: 'chedi' },
  { img: phCart, id: 'cart' }, { img: phKids, id: 'kids' },
  { img: phPalm, id: 'palm' }, { img: phDog, id: 'dog' },
  { img: phHands, id: 'hands' }, { img: phScript, id: 'script' },
];

// The hero shows the product's one output: a short Routte where every stop
// says why it was picked. Illustrative stops — no real venue is named.
const ARTIFACT = [
  { id: 's1', img: expFood, time: '13:10' },
  { id: 's2', img: expMarket, time: '14:20' },
  { id: 's3', img: expCoffee, time: '15:15' },
  { id: 's4', img: expViewpoint, time: '16:10', hero: true },
];

const PRICING = [
  { id: 'free', featured: false },
  { id: 'pro', featured: true },
];

/** Mouse-parallax 3D tilt. Pointer devices only — touch keeps the resting pose. */
const TiltCard = ({ children }: { children: ReactNode }) => {
  const ref = useRef<HTMLDivElement>(null);
  const mx = useMotionValue(0.5);
  const my = useMotionValue(0.5);
  const rx = useSpring(useTransform(my, [0, 1], [6, -6]), { stiffness: 150, damping: 18 });
  const ry = useSpring(useTransform(mx, [0, 1], [-6, 6]), { stiffness: 150, damping: 18 });
  return (
    <motion.div
      ref={ref}
      onPointerMove={(e) => {
        if (e.pointerType === 'touch' || !ref.current) return;
        const r = ref.current.getBoundingClientRect();
        mx.set((e.clientX - r.left) / r.width);
        my.set((e.clientY - r.top) / r.height);
      }}
      onPointerLeave={() => { mx.set(0.5); my.set(0.5); }}
      style={{ rotateX: rx, rotateY: ry, transformPerspective: 1200 }}
      className="[transform-style:preserve-3d] will-change-transform"
    >
      {children}
    </motion.div>
  );
};

/** "Your afternoon Routte" — the thing the app makes, as the hero visual. */
const RouteArtifact = () => {
  const { t } = useTranslation();
  return (
    <div className="relative mx-auto w-full max-w-[400px] rounded-3xl overflow-hidden border border-border bg-card shadow-elevated">
      <div className="p-5 pb-3">
        <p className="text-[10px] font-mono-data uppercase tracking-[0.24em] text-accent">{t('landing.artifact.eyebrow')}</p>
        <p className="mt-1 text-[12px] font-mono-data text-muted-foreground">{t('landing.artifact.meta')}</p>
      </div>
      <ol className="px-5 pb-5 space-y-2.5">
        {ARTIFACT.map((s, i) => (
          <li key={s.id} className={`rounded-2xl border p-2.5 ${s.hero ? 'border-accent/50 bg-accent/5' : 'border-border'}`}>
            <div className="flex items-center gap-2.5">
              <img src={s.img} alt="" className="w-11 h-11 rounded-xl object-cover shrink-0" loading="lazy" decoding="async" />
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-mono-data text-muted-foreground">0{i + 1} · {s.time}</p>
                <p className="text-sm font-display font-bold text-foreground leading-tight truncate">{t(`landing.artifact.${s.id}.name`)}</p>
              </div>
            </div>
            <div className="mt-2 border-l-2 border-accent/60 pl-2">
              <p className="text-[8.5px] font-mono-data font-bold uppercase tracking-[0.18em] text-accent">{t('route.whyPicked')}</p>
              <p className="text-[11.5px] leading-snug text-foreground/85">{t(`landing.artifact.${s.id}.why`)}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="px-5 pb-5">
        <div className="h-11 rounded-2xl bg-gradient-accent text-accent-foreground text-sm font-bold flex items-center justify-center gap-2">
          {t('landing.artifact.start')} <ArrowRight className="w-4 h-4" />
        </div>
      </div>
    </div>
  );
};

/**
 * The First 300, counted live from the network: places whose story and
 * "when" are in. It starts at zero on purpose — the site says where the city
 * actually is, not where we'd like it to be. Falls back to the static line if
 * the count can't be read.
 */
type NetStats = { ready: number; target: number; stories: number; live_now: number; confirmations: number };
const CityCounter = () => {
  const { t } = useTranslation();
  const [s, setS] = useState<NetStats | null>(null);
  useEffect(() => {
    let off = false;
    (supabase.rpc as any)('network_stats', { p_city: 'Chiang Mai' })
      .then(({ data, error }: { data: NetStats | null; error: unknown }) => { if (!off && !error && data) setS(data); });
    return () => { off = true; };
  }, []);
  // Below 30 ready, a row of zeros reads as an empty app rather than an honest
  // start — say what is happening instead, and point at the sample.
  if (!s || s.ready < 30) return (
    <p className="text-[12px] text-muted-foreground">
      {t('landing.cities.early')} · <a href="/demo" className="text-accent underline underline-offset-2">{t('landing.cities.sample')}</a>
    </p>
  );
  const pct = Math.min(100, (s.ready / (s.target || 300)) * 100);
  return (
    <div className="mt-1">
      <p className="font-mono-data text-[12px] text-foreground tabular-nums">
        <span className="text-accent font-bold">{s.ready}</span> / {s.target} <span className="text-muted-foreground">{t('landing.cities.ready')}</span>
      </p>
      <div className="mt-2 h-1 rounded-full bg-border overflow-hidden">
        <div className="h-full bg-gradient-accent" style={{ width: `${Math.max(pct, 1)}%` }} />
      </div>
      <p className="mt-1.5 text-[11px] text-muted-foreground">
        {t('landing.cities.counts', { stories: s.stories, live: s.live_now, confirmed: s.confirmations })}
      </p>
    </div>
  );
};

const Eyebrow = ({ children }: { children: ReactNode }) => (
  <div className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent">{children}</div>
);

const Landing = () => {
  const { t, i18n } = useTranslation();
  // Thai first here, unlike the app: everyone this page is written for is
  // standing in Thailand. An explicit choice still wins, and persists.
  useEffect(() => { setDefaultLanguage('th'); }, []);
  const lang = i18n.language === 'th' ? 'th' : 'en';
  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  // routte.to/#routte-100 from another page (/launch, the SEO pages): this page
  // is lazy, so the browser's own jump to the anchor has already missed it.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!id) return;
    const timer = setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }), 60);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="min-h-dvh bg-background text-foreground overflow-x-hidden">
      <PageMeta path="/" title={t('site.meta.landingTitle')} description={t('site.meta.landingDesc')} />
      {/* Nav */}
      <header className="sticky top-0 z-40 backdrop-blur-xl bg-background/70 border-b border-border/50 safe-area-top">
        <div className="max-w-6xl mx-auto flex items-center justify-between px-5 h-14">
          <span className="font-logo text-lg">ROUTTE</span>
          <div className="flex items-center gap-2">
            <button onClick={() => scrollTo('routte-100')} className="hidden md:inline text-[13px] text-muted-foreground hover:text-foreground transition-colors px-3 py-2">{t('landing.nav.r100')}</button>
            <a href={BUSINESS} className="hidden sm:inline text-[13px] text-muted-foreground hover:text-foreground transition-colors px-3 py-2">{t('landing.nav.business')}</a>
            {/* Routte Data is a priced product with its own buyers (tourism
                boards, chains), so it keeps a place in the nav. */}
            <Link to="/data" className="hidden sm:inline text-[13px] text-muted-foreground hover:text-foreground transition-colors px-3 py-2">{t('landing.nav.data')}</Link>
            <div className="flex items-center gap-0.5 p-0.5 rounded-full border border-border surface-2">
              {(['th', 'en'] as const).map((lng) => (
                <button key={lng} onClick={() => setLanguage(lng)}
                  className={`px-2.5 h-7 rounded-full text-[11px] font-bold transition-colors ${lang === lng ? 'bg-gradient-accent text-accent-foreground' : 'text-muted-foreground'}`}>
                  {t(`landing.lang.${lng}`)}
                </button>
              ))}
            </div>
            <button onClick={() => scrollTo(APP_STORE_READY ? 'download' : 'routte-100')} className="px-4 h-9 rounded-full bg-gradient-accent text-accent-foreground text-[13px] font-bold flex items-center gap-1.5">
              {t('landing.nav.getApp')} <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0">
          <img src={heroImg} alt="" className="w-full h-full object-cover opacity-35" />
          <div className="absolute inset-0 bg-gradient-to-b from-background/80 via-background/90 to-background" />
          <motion.div
            aria-hidden
            className="absolute inset-0 pointer-events-none"
            animate={{ opacity: [0.45, 0.8, 0.45] }}
            transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
            style={{ background: 'radial-gradient(55% 45% at 72% 28%, hsl(var(--accent) / 0.20), transparent 70%)' }}
          />
          <div className="absolute inset-0 noise opacity-50" />
        </div>
        <div className="relative max-w-6xl mx-auto px-5 pt-14 pb-16 md:pt-24 md:pb-24 grid md:grid-cols-2 gap-12 items-center">
          <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            {/* The invitation, one tap from the top of the site. */}
            <a href="/launch" className="mb-4 flex w-fit items-center gap-2 rounded-full border border-border surface-2 pl-2 pr-3 h-8 text-[12px] font-semibold text-foreground hover:border-accent/40 transition-colors">
              <span className="inline-flex items-center justify-center h-5 px-2 rounded-full bg-gradient-accent text-accent-foreground text-[10px] font-bold">7.11</span>
              {t('landing.launchLink')} <ArrowRight className="w-3.5 h-3.5 text-accent" />
            </a>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent border border-accent/30 bg-accent/10 rounded-full px-3 py-1">
              <MapPin className="w-3 h-3" /> {t('landing.hero.eyebrow')}
            </div>
            <h1 className="mt-5 text-[42px] md:text-6xl font-display font-bold leading-[1.02] tracking-tight text-balance">
              {t('landing.hero.title')}
              <br />
              <span className="font-serif-editorial italic font-normal text-accent">{t('landing.hero.title2')}</span>
            </h1>
            <p className="mt-5 text-base md:text-lg text-muted-foreground max-w-lg">{t('landing.hero.body')}</p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              {APP_STORE_READY ? (
                <a href={APP_STORE} target="_blank" rel="noreferrer" className="h-[52px] px-6 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm inline-flex items-center gap-2 glow-accent active:scale-[0.98] transition-transform">
                  <Apple className="w-4 h-4" /> {t('landing.download.ios')}
                </a>
              ) : (
                <button onClick={() => scrollTo('routte-100')} className="h-[52px] px-6 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm inline-flex items-center gap-2 glow-accent active:scale-[0.98] transition-transform">
                  <Users className="w-4 h-4" /> {t('landing.hero.cta')}
                </button>
              )}
              <Link to="/demo" className="h-[52px] px-5 rounded-2xl border border-border surface-2 text-foreground font-bold text-sm inline-flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-accent" /> {t('landing.hero.r100')}
              </Link>
            </div>
          </motion.div>
          <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.1 }}>
            <TiltCard><RouteArtifact /></TiltCard>
          </motion.div>
        </div>
      </section>

      {/* The city, in numbers — the keynote's opening (sources on the page) */}
      <section className="max-w-6xl mx-auto px-5 pt-16 md:pt-24">
        <Eyebrow>{t('landing.city.eyebrow')}</Eyebrow>
        <div className="mt-6 grid md:grid-cols-2 gap-8 md:gap-12">
          <div>
            <p className="text-sm text-muted-foreground">{t('landing.city.visitorsLead')}</p>
            <p className="mt-1 font-display font-bold tabular-nums leading-none text-6xl md:text-8xl">9.36<span className="ml-2 text-xl md:text-3xl text-accent">{t('landing.city.visitorsUnit')}</span></p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">{t('landing.city.spendLead')}</p>
            <p className="mt-1 font-display font-bold tabular-nums leading-none text-6xl md:text-8xl text-accent">฿87,738<span className="ml-2 text-xl md:text-3xl text-foreground">{t('landing.city.spendUnit')}</span></p>
          </div>
        </div>
        <div className="mt-10">
          <p className="text-lg md:text-2xl font-display font-bold">{t('landing.city.splitTitle')}</p>
          <div className="mt-4 flex gap-1.5 h-14 md:h-16">
            {([['stay', 36, 'bg-foreground text-background'], ['food', 23, 'bg-gradient-accent text-accent-foreground'], ['shop', 18, 'bg-gradient-accent text-accent-foreground'], ['other', 23, 'bg-muted text-foreground']] as const).map(([k, n, cls]) => (
              <div key={k} className={`rounded-xl flex items-end p-2.5 md:p-3 font-display font-bold text-xl md:text-2xl tabular-nums ${cls}`} style={{ flex: n }}>{n}</div>
            ))}
          </div>
          <div className="mt-2 flex gap-1.5 text-[12px] font-semibold">
            {([['stay', 36], ['food', 23], ['shop', 18], ['other', 23]] as const).map(([k, n]) => (
              <span key={k} style={{ flex: n }}>{t(`landing.city.${k}`)}</span>
            ))}
          </div>
          <p className="mt-4 text-[11px] text-muted-foreground leading-relaxed max-w-3xl">{t('landing.city.source')}</p>
        </div>
      </section>

      {/* Where the money goes — why local places are still poor */}
      <section className="max-w-6xl mx-auto px-5 py-16 md:py-24">
        <Eyebrow>{t('landing.problem.eyebrow')}</Eyebrow>
        <h2 className="mt-3 text-3xl md:text-5xl font-display font-bold max-w-3xl text-balance leading-tight">{t('landing.problem.title')}</h2>
        <div className="mt-8 grid md:grid-cols-3 gap-4">
          {(['p1', 'p2', 'p3'] as const).map((p, i) => (
            <div key={p} className="rounded-3xl border border-border surface-2 p-6">
              <p className="text-[11px] font-mono-data text-accent">0{i + 1}</p>
              <h3 className="mt-2 text-lg font-display font-bold">{t(`landing.problem.${p}.title`)}</h3>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{t(`landing.problem.${p}.body`)}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-muted-foreground">{t('landing.problem.leakSource')}</p>

        {/* Hub vs network — the one diagram in the keynote */}
        <div className="mt-12 rounded-3xl border border-border bg-card p-6 md:p-10">
          <h3 className="text-2xl md:text-3xl font-display font-bold">{t('landing.problem.decTitle')}</h3>
          <div className="mt-6 grid sm:grid-cols-2 gap-6">
            <div className="flex items-center gap-4">
              <svg viewBox="0 0 80 80" className="w-20 h-20 shrink-0" aria-hidden>
                {[[10, 20], [70, 16], [8, 60], [72, 62], [40, 4], [40, 76]].map(([x, y], i) => (
                  <g key={i}><line x1="40" y1="40" x2={x} y2={y} stroke="currentColor" className="text-muted-foreground" strokeWidth="1.5" /><circle cx={x} cy={y} r="3.5" className="fill-muted-foreground" /></g>
                ))}
                <circle cx="40" cy="40" r="11" className="fill-foreground" />
              </svg>
              <div>
                <p className="font-display font-bold">{t('landing.problem.decToday')}</p>
                <p className="text-[13px] text-muted-foreground">{t('landing.problem.decTodayBody')}</p>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <svg viewBox="0 0 80 80" className="w-20 h-20 shrink-0 text-accent" aria-hidden>
                {([[12, 22, 40, 10], [40, 10, 68, 24], [68, 24, 62, 58], [62, 58, 34, 70], [34, 70, 10, 52], [10, 52, 12, 22], [12, 22, 40, 40], [40, 10, 40, 40], [68, 24, 40, 40], [62, 58, 40, 40], [34, 70, 40, 40], [10, 52, 40, 40]] as const).map(([a, b, c, d], i) => (
                  <line key={i} x1={a} y1={b} x2={c} y2={d} stroke="currentColor" strokeWidth="1.5" />
                ))}
                {[[12, 22], [40, 10], [68, 24], [62, 58], [34, 70], [10, 52], [40, 40]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="4.5" fill="currentColor" />)}
              </svg>
              <div>
                <p className="font-display font-bold text-accent">{t('landing.problem.decRoutte')}</p>
                <p className="text-[13px] text-muted-foreground">{t('landing.problem.decRoutteBody')}</p>
              </div>
            </div>
          </div>
        </div>
        {/* The line the whole pitch hangs on — sized like it. */}
        <p className="mt-12 text-center font-display font-bold text-2xl md:text-5xl text-foreground text-balance leading-tight">{t('landing.problem.line')}</p>
      </section>

      {/* How Routte decides — the formula, readable in ten seconds */}
      <section className="max-w-6xl mx-auto px-5 pb-16 md:pb-24">
        <div className="rounded-3xl border border-border bg-card p-6 md:p-12">
          <Eyebrow>{t('landing.engine.eyebrow')}</Eyebrow>
          <h2 className="mt-3 text-2xl md:text-3xl font-display font-bold max-w-2xl text-balance">{t('landing.engine.title')}</h2>
          <div className="mt-8 flex flex-wrap items-center gap-2 md:gap-3">
            {([
              { k: 'place', icon: MapPin },
              { k: 'story', icon: BookOpen },
              { k: 'context', icon: Clock },
              { k: 'you', icon: User },
              { k: 'live', icon: Radio },
            ] as const).map(({ k, icon: Icon }, i) => (
              <div key={k} className="flex items-center gap-2 md:gap-3">
                {i > 0 && <Plus className="w-4 h-4 text-muted-foreground shrink-0" />}
                <div className="rounded-2xl border border-border surface-2 px-3.5 py-2.5 min-w-[108px]">
                  <p className="text-[12px] font-display font-bold flex items-center gap-1.5"><Icon className="w-3.5 h-3.5 text-accent" /> {t(`landing.engine.${k}.name`)}</p>
                  <p className="text-[11px] text-muted-foreground">{t(`landing.engine.${k}.what`)}</p>
                </div>
              </div>
            ))}
            <Equal className="w-5 h-5 text-accent shrink-0" />
            <div className="rounded-2xl bg-gradient-accent text-accent-foreground px-4 py-2.5 font-display font-bold">{t('landing.engine.result')}</div>
          </div>
          <p className="mt-6 text-sm text-muted-foreground max-w-2xl">{t('landing.engine.note')}</p>

          <div className="mt-8 grid md:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-border p-5">
              <p className="text-sm font-display font-bold flex items-center gap-2"><Navigation className="w-4 h-4 text-accent" /> {t('landing.modes.routte.name')}</p>
              <p className="mt-1.5 text-sm text-muted-foreground">{t('landing.modes.routte.body')}</p>
            </div>
            <div className="rounded-2xl border border-border p-5">
              <p className="text-sm font-display font-bold flex items-center gap-2"><Footprints className="w-4 h-4 text-accent" /> {t('landing.modes.walk.name')}</p>
              <p className="mt-1.5 text-sm text-muted-foreground">{t('landing.modes.walk.body')}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Real experiences */}
      <section className="max-w-6xl mx-auto px-5 pb-16 md:pb-24">
        <div className="mb-8 md:flex md:items-end md:justify-between md:gap-8">
          <div>
            <Eyebrow>{t('landing.exp.eyebrow')}</Eyebrow>
            <h2 className="mt-3 text-2xl md:text-3xl font-display font-bold max-w-md text-balance">{t('landing.exp.title')}</h2>
          </div>
          <p className="mt-3 md:mt-0 text-sm text-muted-foreground max-w-xs">{t('landing.exp.body')}</p>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
          {EXPERIENCES.map((e, i) => (
            <motion.div key={e.id}
              initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: (i % 4) * 0.06 }}
              className="group relative rounded-2xl overflow-hidden aspect-[3/4] border border-border">
              <img src={e.img} alt={t(`landing.exp.${e.id}`)} loading="lazy" decoding="async"
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
              <div className="absolute inset-0 bg-gradient-to-t from-background via-background/25 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-3">
                <p className="text-sm font-display font-bold text-foreground leading-tight">{t(`landing.exp.${e.id}`)}</p>
              </div>
            </motion.div>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-muted-foreground">{t('landing.exp.credit')}</p>
      </section>

      {/* For local businesses */}
      <section className="max-w-6xl mx-auto px-5 pb-16 md:pb-24">
        <div className="rounded-3xl border border-border bg-card p-6 md:p-12 grid md:grid-cols-[1.15fr_1fr] gap-10 items-start">
          <div>
            <Eyebrow>{t('landing.business.eyebrow')}</Eyebrow>
            <h2 className="mt-3 text-2xl md:text-3xl font-display font-bold text-balance">{t('landing.business.title')}</h2>
            <p className="mt-3 text-sm md:text-base text-muted-foreground leading-relaxed">{t('landing.business.body')}</p>
            <ul className="mt-5 space-y-2">
              {(['p1', 'p2', 'p3', 'p4', 'p5'] as const).map((v) => (
                <li key={v} className="flex items-start gap-2 text-[13px] text-muted-foreground leading-relaxed">
                  <Check className="w-3.5 h-3.5 text-accent mt-0.5 shrink-0" /> {t(`landing.business.${v}`)}
                </li>
              ))}
            </ul>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <a href={`${BUSINESS}/#register`}
                className="h-[52px] px-6 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm inline-flex items-center gap-2 active:scale-[0.98] transition-transform">
                <Store className="w-4 h-4" /> {t('landing.business.cta')}
              </a>
              <a href={BUSINESS} className="text-[13px] text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
                {t('landing.business.secondary')} <ChevronRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
          <div className="rounded-2xl border border-border surface-2 p-5">
            <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-muted-foreground">{t('landing.gp.title')}</p>
            <div className="mt-4 space-y-3">
              {([
                { k: 'delivery', pct: 32, label: '30–32%' },
                { k: 'booking', pct: 25, label: '15–25%' },
                { k: 'routte', pct: 10, label: '10%' },
              ] as const).map((r) => (
                <div key={r.k}>
                  <div className="flex items-baseline justify-between text-[13px]">
                    <span className={r.k === 'routte' ? 'font-display font-bold text-foreground' : 'text-muted-foreground'}>{t(`landing.gp.${r.k}`)}</span>
                    <span className={`font-mono-data ${r.k === 'routte' ? 'text-accent font-bold' : 'text-foreground'}`}>{r.label}</span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-background overflow-hidden">
                    <div className={`h-full rounded-full ${r.k === 'routte' ? 'bg-gradient-accent' : 'bg-muted-foreground/40'}`} style={{ width: `${(r.pct / 32) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-4 text-[11px] text-muted-foreground leading-relaxed">{t('landing.gp.note')}</p>
          </div>
        </div>
      </section>

      {/* The turn — the question every platform answers "yes" to */}
      <section className="max-w-6xl mx-auto px-5 pb-16 md:pb-24">
        <Eyebrow>{t('landing.turn.eyebrow')}</Eyebrow>
        <p className="mt-4 text-3xl md:text-5xl font-display font-bold text-balance leading-tight">{t('landing.turn.q')}</p>
        <p className="mt-3 text-sm text-muted-foreground">{t('landing.turn.qNote')}</p>
        <div className="mt-8 rounded-3xl bg-gradient-accent text-accent-foreground p-8 md:p-12">
          <p className="text-3xl md:text-5xl font-display font-bold text-balance leading-tight">{t('landing.turn.answer')}</p>
        </div>
        <div className="mt-4 grid md:grid-cols-3 gap-4">
          {([['r1', Users], ['r2', ArrowUp], ['r3', Check]] as const).map(([k, Icon], i) => (
            <div key={k} className="rounded-3xl border border-border surface-2 p-6">
              <p className="text-[11px] font-mono-data text-accent flex items-center gap-1.5"><Icon className="w-3.5 h-3.5" /> 0{i + 1}</p>
              <h3 className="mt-2 text-lg font-display font-bold">{t(`landing.turn.${k}t`)}</h3>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{t(`landing.turn.${k}b`)}</p>
            </div>
          ))}
        </div>
        <Link to="/how-routte-chooses" className="mt-4 text-[13px] font-bold text-accent inline-flex items-center gap-1">
          {t('landing.turn.rules')} <ChevronRight className="w-3.5 h-3.5" />
        </Link>

        {/* Routte for Venues — tools, never reach */}
        <div className="mt-10 rounded-3xl border border-border bg-card p-6 md:p-10">
          <Eyebrow>{t('landing.tools.eyebrow')}</Eyebrow>
          <h3 className="mt-3 text-2xl md:text-3xl font-display font-bold">{t('landing.tools.title')}</h3>
          <ul className="mt-5 grid sm:grid-cols-2 gap-3">
            {(['t1', 't2', 't3', 't4'] as const).map((k) => (
              <li key={k} className="flex items-start gap-2 text-[13px] text-muted-foreground leading-relaxed">
                <Wrench className="w-3.5 h-3.5 text-accent mt-0.5 shrink-0" /> {t(`landing.tools.${k}`)}
              </li>
            ))}
          </ul>
          <p className="mt-5 rounded-2xl border border-accent/40 bg-accent/10 px-4 py-3 text-[13px] font-semibold text-foreground">{t('landing.tools.note')}</p>
        </div>
      </section>

      {/* One city at a time */}
      <section className="max-w-6xl mx-auto px-5 pb-16 md:pb-24">
        <div className="grid md:grid-cols-[1fr_1.1fr] gap-8 items-center">
          <div>
            <Eyebrow>{t('landing.cities.eyebrow')}</Eyebrow>
            <h2 className="mt-3 text-2xl md:text-3xl font-display font-bold text-balance">{t('landing.cities.title')}</h2>
            <p className="mt-3 text-sm md:text-base text-muted-foreground leading-relaxed">{t('landing.cities.body')}</p>
          </div>
          <div className="rounded-3xl border border-border surface-2 divide-y divide-border">
            <div className="p-5 flex items-center gap-3">
              <span className="w-2 h-2 rounded-full bg-accent animate-pulse" />
              <div className="flex-1">
                <p className="font-display font-bold">{t('landing.cities.cm')}</p>
                <CityCounter />
              </div>
              <span className="text-[10px] font-mono-data uppercase tracking-wider text-accent">{t('landing.cities.cmWhen')}</span>
            </div>
            <div className="p-5 flex items-center gap-3 text-muted-foreground">
              <span className="w-2 h-2 rounded-full bg-border" />
              <p className="flex-1 text-sm">{t('landing.cities.next')}</p>
              <span className="text-[10px] font-mono-data uppercase tracking-wider">{t('landing.cities.nextWhen')}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Routte 100 */}
      <section id="routte-100" className="max-w-6xl mx-auto px-5 pb-16 md:pb-24 scroll-mt-20">
        <div className="relative rounded-3xl overflow-hidden border border-accent/30 bg-gradient-to-br from-accent/12 to-transparent p-6 md:p-12 grid md:grid-cols-2 gap-8 items-start">
          <div>
            <Eyebrow>{t('landing.r100.eyebrow')}</Eyebrow>
            <h2 className="mt-3 text-2xl md:text-4xl font-display font-bold text-balance">{t('landing.r100.title')}</h2>
            <p className="mt-3 text-sm md:text-base text-muted-foreground leading-relaxed">{t('landing.r100.body')}</p>
            <ul className="mt-5 space-y-2">
              {(['p1', 'p2', 'p3'] as const).map((v) => (
                <li key={v} className="flex items-start gap-2 text-[13px] text-muted-foreground leading-relaxed">
                  <Check className="w-3.5 h-3.5 text-accent mt-0.5 shrink-0" /> {t(`landing.r100.${v}`)}
                </li>
              ))}
            </ul>
          </div>
          <Routte100Form />
        </div>
      </section>

      {/* Pricing — the same tiers the app sells, same numbers (src/lib/billing.ts) */}
      <section className="max-w-6xl mx-auto px-5 pb-16 md:pb-24">
        <div className="flex items-end justify-between mb-6">
          <h2 className="text-2xl md:text-3xl font-display font-bold">{t('landing.pricing.title')}</h2>
          <span className="text-[11px] font-mono-data uppercase tracking-wider text-muted-foreground">{t('landing.pricing.eyebrow')}</span>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {PRICING.map((p) => (
            <div key={p.id} className={`relative rounded-3xl border p-6 ${p.featured ? 'border-accent/50 bg-gradient-to-br from-accent/12 to-transparent' : 'border-border surface-2'}`}>
              <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent">{t(`landing.pricing.${p.id}.pitch`)}</p>
              <h3 className="mt-2 text-lg font-display font-bold">{t(`landing.pricing.${p.id}.name`)}</h3>
              <p className="mt-1 text-3xl font-display font-bold tabular-nums">
                {t(`landing.pricing.${p.id}.price`)}<span className="text-xs text-muted-foreground font-normal"> {t(`landing.pricing.${p.id}.cadence`)}</span>
              </p>
              <ul className="mt-5 space-y-2">
                {(['p1', 'p2', 'p3'] as const).map((pt) => (
                  <li key={pt} className="text-[13px] text-muted-foreground leading-relaxed flex gap-2">
                    <Check className="w-3.5 h-3.5 text-accent mt-0.5 shrink-0" />{t(`landing.pricing.${p.id}.${pt}`)}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Download band */}
      <section id="download" className="max-w-6xl mx-auto px-5 pb-20 scroll-mt-20">
        <div className="relative rounded-3xl overflow-hidden border border-border bg-card">
          <div className="absolute inset-0 noise opacity-40" />
          <div className="relative p-8 md:p-14 text-center">
            <h2 className="text-2xl md:text-4xl font-display font-bold tracking-tight text-balance">{t('landing.download.title')}</h2>
            <p className="mt-3 text-sm md:text-base text-muted-foreground max-w-md mx-auto">{t('landing.download.body')}</p>
            {APP_STORE_READY ? (
              <a href={APP_STORE} target="_blank" rel="noreferrer"
                className="mt-6 h-[52px] px-6 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm inline-flex items-center gap-2 glow-accent active:scale-[0.98] transition-transform">
                <Apple className="w-4 h-4" /> {t('landing.download.ios')}
              </a>
            ) : (
              <button onClick={() => scrollTo('routte-100')}
                className="mt-6 h-[52px] px-6 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm inline-flex items-center gap-2 glow-accent active:scale-[0.98] transition-transform">
                <Users className="w-4 h-4" /> {t('landing.hero.cta')}
              </button>
            )}
            <p className="mt-6 text-[12px] font-semibold text-muted-foreground inline-flex items-center gap-1.5">
              <Play className="w-3.5 h-3.5" /> {t('landing.download.androidSoon')}
            </p>
            <WaitlistForm />
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border/50">
        <div className="max-w-6xl mx-auto px-5 py-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-center sm:text-left">
            <span className="font-logo text-sm">ROUTTE</span>
            <p className="text-[11px] text-muted-foreground mt-0.5">{t('common.tagline')}</p>
          </div>
          <div className="flex items-center gap-5 text-[13px] text-muted-foreground flex-wrap justify-center">
            <a href={BUSINESS} className="hover:text-foreground">{t('landing.nav.business')}</a>
            <a href="/launch" className="hover:text-foreground">{t('launch.eyebrow')}</a>
            <Link to="/how-routte-chooses" className="hover:text-foreground">{t('howChooses.link')}</Link>
            <Link to="/data" className="hover:text-foreground">{t('landing.footer.data')}</Link>
            <Link to="/support" className="hover:text-foreground">{t('legal.support.title')}</Link>
            <Link to="/privacy" className="hover:text-foreground">{t('landing.footer.privacy')}</Link>
            <Link to="/terms" className="hover:text-foreground">{t('landing.footer.terms')}</Link>
          </div>
          <span className="text-[11px] text-muted-foreground">{t('landing.footer.rights')}</span>
        </div>
        {/* ODbL: place outlines (name, position, hours) start from OSM; photos,
            travel times and thin-area top-ups come from Google (see /privacy). */}
        <p className="max-w-6xl mx-auto px-5 pb-6 text-[10px] text-muted-foreground/70 text-center sm:text-left">
          {t('common.osm')} <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline hover:text-foreground">© OpenStreetMap contributors</a>
          {' · '}{t('site.googleCredit')}
        </p>
      </footer>
    </div>
  );
};

export default Landing;
