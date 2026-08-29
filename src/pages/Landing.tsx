import { useState, useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { setLanguage, setDefaultLanguage } from '@/i18n';
import { motion, AnimatePresence, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { Sparkles, MapPin, ArrowRight, Apple, Play, ChevronRight, QrCode, TrendingUp, Check, Loader2, Store } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { getStoredRef, captureRef } from '@/lib/referral';
import heroImg from '@/assets/hero-home-new.webp';
import Shield from '@/components/Shield';
// Real Thailand travel photography — this is what makes routte.to read like a
// travel app, not an abstract AI landing page.
import expTemple from '@/assets/stop-temple.webp';
import expFood from '@/assets/stop-food.webp';
import expCoffee from '@/assets/stop-coffee.webp';
import expMarket from '@/assets/stop-market.webp';
import expViewpoint from '@/assets/stop-viewpoint.webp';
import expHeritage from '@/assets/stop-heritage.webp';
import expCooking from '@/assets/act-cooking.webp';
import expKayak from '@/assets/act-kayak.webp';
import expElephant from '@/assets/act-elephant.webp';
import expBistro from '@/assets/stop-bistro.webp';

/** Capture demand while the app is download-only — no more dead-end store chips. */
const WaitlistForm = () => {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async () => {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { toast.error(t('landing.download.invalidEmail')); return; }
    setBusy(true);
    captureRef(window.location.search); // carry any ?ref= into the waitlist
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
      <input
        value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder={t('landing.download.email')}
        onKeyDown={(e) => e.key === 'Enter' && submit()}
        className="w-full sm:flex-1 h-12 px-4 rounded-2xl border border-border surface-2 text-sm text-foreground outline-none focus:border-accent"
      />
      <button onClick={submit} disabled={busy}
        className="w-full sm:w-auto h-12 px-6 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-60">
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />} {t('landing.download.notify')}
      </button>
    </div>
  );
};

const BUSINESS = 'https://partner.routte.to';
// ROUTTE shipped. The page used to collect a waitlist for an app anyone could
// already download — the worst kind of stale copy, because it turns arriving
// demand away. Android is still genuinely unreleased, so that half keeps the
// waitlist and says so.
const APP_STORE = 'https://apps.apple.com/th/app/routte-trips-with-a-story/id6792790230';

// Real experiences the AI weaves into a day — each is a real photo, not an icon.
const EXPERIENCES = [
  { img: expTemple, id: 'temple' }, { img: expFood, id: 'food' },
  { img: expCooking, id: 'cooking' }, { img: expKayak, id: 'kayak' },
  { img: expCoffee, id: 'coffee' }, { img: expMarket, id: 'market' },
  { img: expElephant, id: 'elephant' }, { img: expViewpoint, id: 'viewpoint' },
];

const CHAPTERS = [
  { t: '08:00', id: 'c1', hero: false },
  { t: '10:30', id: 'c2', hero: false },
  { t: '13:00', id: 'c3', hero: false },
  { t: '16:30', id: 'c4', hero: true },
];

// Matches the in-app Pro tier crest exactly (see badges table: 🌏 gold enamel).
const PRO_CREST = { shape: 'heater' as const, color: '#f97316', finish: 'enamel' as const, rim: 'gold' as const, emblem: '🌏' };

// Mirrors src/lib/billing.ts TIER_FEATURES and PLAN_PRICE — keep in sync. Two
// tiers, not three: Trip Pass, Routter and Vanguard were retired, and a public
// page still selling them is what App Review quotes back in a rejection.
const PRICING = [
  { id: 'free', featured: false },
  { id: 'pro', featured: true },
];

/** The passport artifact — the same object the app renders, used as the hero visual. */
const PassportArtifact = () => {
  const { t } = useTranslation();
  return (
  <div className="relative mx-auto w-full max-w-[380px]">
    <div className="relative z-10 rounded-3xl overflow-hidden border border-border shadow-elevated" style={{ transform: 'rotate(-2deg)' }}>
      <div className="absolute inset-0 bg-gradient-to-br from-accent/25 via-background to-background" />
      <div className="absolute inset-0 noise opacity-60" />
      <div className="relative p-6">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-mono-data uppercase tracking-[0.28em] text-accent">{t('landing.passport.label')}</span>
          <span className="text-[10px] font-mono-data text-muted-foreground">LVL 7</span>
        </div>
        <div className="flex items-center gap-4 mt-4">
          <div className="w-11 shrink-0"><Shield design={PRO_CREST} name="ROUTTE Pro" /></div>
          <div>
            <p className="text-xl font-display font-bold text-foreground">ROUTTE Pro</p>
            <p className="text-[12px] text-muted-foreground italic">“{t('landing.passport.blurb')}”</p>
          </div>
        </div>
        <div className="mt-5 rounded-2xl border border-accent/25 bg-accent/10 p-4 flex items-center justify-between">
          <span className="text-[11px] text-muted-foreground flex items-center gap-1.5"><TrendingUp className="w-3.5 h-3.5 text-accent" /> {t('landing.passport.saved')}</span>
          <span className="text-2xl font-display font-bold text-accent tabular-nums">฿12,480</span>
        </div>
        <p className="text-[9px] font-mono-data uppercase tracking-[0.2em] text-muted-foreground mt-5 mb-2">{t('landing.passport.badges')}</p>
        <div className="flex flex-wrap gap-2">
          {[
            { emblem: '🌏', name: 'ROUTTE Pro', color: '#f97316' },
            { emblem: '☕', name: 'Coffee Club', color: '#a3e635' },
            { emblem: '🌙', name: 'Night Owl', color: '#818cf8' },
          ].map((b) => (
            <span key={b.name} className="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full bg-secondary/60 border border-border">
              <span className="relative w-6 h-6 rounded-full flex items-center justify-center text-[13px] leading-none shrink-0"
                style={{ backgroundColor: `${b.color}22`, boxShadow: `inset 0 0 0 1px ${b.color}55` }}>
                {b.emblem}
                <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-accent flex items-center justify-center ring-2 ring-background">
                  <Check className="w-2 h-2 text-accent-foreground" strokeWidth={3.5} />
                </span>
              </span>
              <span className="text-[11px] font-semibold text-foreground truncate max-w-[110px]">{b.name}</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  </div>
  );
};

/** The signature moment — the italic word breathes through the ways a day can be told. */
const RotatingWord = () => {
  const { t } = useTranslation();
  const words = t('landing.hero.words', { returnObjects: true }) as string[];
  const [i, setI] = useState(0);
  useEffect(() => {
    setI(0);
    const timer = setInterval(() => setI((v) => (v + 1) % words.length), 3400);
    return () => clearInterval(timer);
  }, [words.length]);
  return (
    <span className="relative inline-flex align-baseline">
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={i}
          initial={{ opacity: 0, y: '0.3em', filter: 'blur(6px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          exit={{ opacity: 0, y: '-0.3em', filter: 'blur(6px)' }}
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          className="font-serif-editorial italic font-normal inline-block"
        >
          {words[i]}
        </motion.span>
      </AnimatePresence>
    </span>
  );
};

/** Mouse-parallax 3D tilt. Pointer devices only — touch keeps the resting pose. */
const TiltCard = ({ children }: { children: ReactNode }) => {
  const ref = useRef<HTMLDivElement>(null);
  const mx = useMotionValue(0.5);
  const my = useMotionValue(0.5);
  const rx = useSpring(useTransform(my, [0, 1], [7, -7]), { stiffness: 150, damping: 18 });
  const ry = useSpring(useTransform(mx, [0, 1], [-7, 7]), { stiffness: 150, damping: 18 });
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

const Landing = () => {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  // Thai first here, unlike the app. Everyone this page is written for is
  // standing in Thailand, and setDefaultLanguage only fills in when the visitor
  // has never chosen — an explicit choice still wins, and persists.
  useEffect(() => { setDefaultLanguage('th'); }, []);
  const lang = i18n.language === 'th' ? 'th' : 'en';
  // Routte is app-only — routte.to promotes the download, it doesn't open the web app.
  const getApp = () => document.getElementById('download')?.scrollIntoView({ behavior: 'smooth' });

  return (
    <div className="min-h-dvh bg-background text-foreground overflow-x-hidden">
      {/* Nav */}
      <header className="sticky top-0 z-40 backdrop-blur-xl bg-background/70 border-b border-border/50 safe-area-top">
        <div className="max-w-6xl mx-auto flex items-center justify-between px-5 h-14">
          <span className="font-logo text-lg">ROUTTE</span>
          <div className="flex items-center gap-2">
            <a href={BUSINESS} className="hidden sm:inline text-[13px] text-muted-foreground hover:text-foreground transition-colors px-3 py-2">{t('landing.nav.business')}</a>
            {/* Routte Data is a priced product with its own buyers (tourism
                boards, chains). Leaving it as a footer link hid an entire half
                of the business from everyone who never scrolled to the end. */}
            <button onClick={() => navigate('/data')} className="hidden sm:inline text-[13px] text-muted-foreground hover:text-foreground transition-colors px-3 py-2">{t('landing.nav.data')}</button>
            <div className="flex items-center gap-0.5 p-0.5 rounded-full border border-border surface-2">
              {(['th', 'en'] as const).map((lng) => (
                <button key={lng} onClick={() => setLanguage(lng)}
                  className={`px-2.5 h-7 rounded-full text-[11px] font-bold transition-colors ${lang === lng ? 'bg-gradient-accent text-accent-foreground' : 'text-muted-foreground'}`}>
                  {t(`landing.lang.${lng}`)}
                </button>
              ))}
            </div>
            <button onClick={getApp} className="px-4 h-9 rounded-full bg-gradient-accent text-accent-foreground text-[13px] font-bold flex items-center gap-1.5">
              {t('landing.nav.getApp')} <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero — copy + the real passport artifact */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0">
          <img src={heroImg} alt="" className="w-full h-full object-cover opacity-40" />
          {/* Stronger scrim so the headline stays legible over the image — esp. on mobile. */}
          <div className="absolute inset-0 bg-gradient-to-b from-background/80 via-background/90 to-background" />
          <div className="absolute inset-0 bg-gradient-to-r from-background/60 via-transparent to-transparent md:from-background/40" />
          {/* Living accent aurora — slow breathing glow, respects reduced-motion via the global rule. */}
          <motion.div
            aria-hidden
            className="absolute inset-0 pointer-events-none"
            animate={{ opacity: [0.45, 0.8, 0.45] }}
            transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
            style={{ background: 'radial-gradient(55% 45% at 72% 28%, hsl(var(--accent) / 0.20), transparent 70%)' }}
          />
          <div className="absolute inset-0 noise opacity-50" />
        </div>
        <div className="relative max-w-6xl mx-auto px-5 pt-16 pb-16 md:pt-24 md:pb-24 grid md:grid-cols-2 gap-12 items-center">
          <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent border border-accent/30 bg-accent/10 rounded-full px-3 py-1">
              <Sparkles className="w-3 h-3" /> {t('landing.hero.eyebrow')}
            </div>
            <h1 className="mt-5 text-4xl md:text-6xl font-display font-bold leading-[1.05] tracking-tight text-balance">
              {t('landing.hero.title')}<br /><RotatingWord />
            </h1>
            <p className="mt-4 text-base md:text-lg text-muted-foreground max-w-lg">
              {t('landing.hero.body')}
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <a href={APP_STORE} target="_blank" rel="noreferrer" className="h-[52px] px-6 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm inline-flex items-center gap-2 glow-accent active:scale-[0.98] transition-transform">
                <Apple className="w-4 h-4" /> {t('landing.hero.cta')}
              </a>
              <span className="inline-flex items-center gap-1.5 h-11 px-4 rounded-xl border border-border surface-2 text-[12px] font-semibold text-muted-foreground">
                <Play className="w-3.5 h-3.5" /> {t('landing.hero.androidSoon')}
              </span>
            </div>
          </motion.div>
          <motion.div initial={{ opacity: 0, scale: 0.94, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.1 }} className="relative pt-6 md:pt-0">
            {/* Accent halo behind the card — pulses gently so the hero feels lit, not pasted. */}
            <motion.div
              aria-hidden
              className="absolute inset-6 rounded-[2rem] blur-3xl pointer-events-none"
              animate={{ opacity: [0.3, 0.55, 0.3], scale: [0.94, 1.04, 0.94] }}
              transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
              style={{ background: 'radial-gradient(circle at 50% 40%, hsl(var(--accent) / 0.28), transparent 70%)' }}
            />
            <motion.div
              className="relative"
              animate={{ y: [0, -10, 0] }}
              transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
            >
              <TiltCard><PassportArtifact /></TiltCard>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* Scan-to-save proof */}
      <section className="max-w-6xl mx-auto px-5 py-16 md:py-24">
        <div className="rounded-3xl border border-border overflow-hidden bg-gradient-to-br from-accent/10 to-transparent p-8 md:p-12 grid md:grid-cols-[1.4fr_1fr] gap-8 items-center">
          <div>
            <div className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent">{t('landing.perks.eyebrow')}</div>
            <h2 className="mt-3 text-2xl md:text-3xl font-display font-bold">{t('landing.perks.title')}</h2>
            <p className="mt-3 text-sm md:text-base text-muted-foreground leading-relaxed">
              {t('landing.perks.body')}
            </p>
          </div>
          <div className="relative rounded-2xl overflow-hidden aspect-[4/3] md:aspect-square border border-border">
            <img src={expBistro} alt="A partner café" loading="lazy" decoding="async" className="absolute inset-0 w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-background/80 via-transparent to-transparent" />
            {/* The passport QR, flashed at the counter */}
            <div className="absolute top-4 right-4 w-20 h-20 rounded-2xl bg-background/95 backdrop-blur border border-border flex items-center justify-center shadow-elevated">
              <QrCode className="w-12 h-12 text-foreground" />
            </div>
            <div className="absolute left-4 bottom-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-accent text-accent-foreground text-[12px] font-bold">
              <TrendingUp className="w-3.5 h-3.5" /> {t('landing.perks.saved')}
            </div>
          </div>
        </div>
      </section>

      {/* The venue network. High on the page on purpose: the AI planning at
          the top is the part anyone can copy, and this is the part they
          cannot — every venue here is a signed relationship with money
          settling into a Thai bank account. */}
      <section className="max-w-6xl mx-auto px-5 pb-16 md:pb-24">
        <div className="rounded-3xl border border-border bg-card p-8 md:p-12">
          <div className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent">{t('landing.business.eyebrow')}</div>
          <div className="mt-3 grid md:grid-cols-[1.2fr_1fr] gap-8 items-center">
            <div>
              <h2 className="text-2xl md:text-3xl font-display font-bold">{t('landing.business.title')}</h2>
              <p className="mt-3 text-sm md:text-base text-muted-foreground leading-relaxed">
                {t('landing.business.body')}
              </p>
              <ul className="mt-5 space-y-2">
                {(['p1', 'p2', 'p3'] as const).map((v) => (
                  <li key={v} className="flex items-start gap-2 text-[13px] text-muted-foreground leading-relaxed">
                    <Check className="w-3.5 h-3.5 text-accent mt-0.5 shrink-0" /> {t(`landing.business.${v}`)}
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-col items-start md:items-center gap-3">
              <a href={`${BUSINESS}/#register`}
                className="h-[52px] px-6 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm inline-flex items-center gap-2 active:scale-[0.98] transition-transform">
                <Store className="w-4 h-4" /> {t('landing.business.cta')}
              </a>
              <a href={BUSINESS} className="text-[13px] text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
                {t('landing.business.secondary')} <ChevronRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Real experiences — actual Thailand photography, the "this is a travel app" moment */}
      <section className="max-w-6xl mx-auto px-5 pb-16 md:pb-24">
        <div className="mb-8 md:flex md:items-end md:justify-between md:gap-8">
          <div>
            <div className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent">{t('landing.exp.eyebrow')}</div>
            <h2 className="mt-3 text-2xl md:text-3xl font-display font-bold max-w-md text-balance">{t('landing.exp.title')}</h2>
          </div>
          <p className="mt-3 md:mt-0 text-sm text-muted-foreground max-w-xs">{t('landing.exp.body')}</p>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
          {EXPERIENCES.map((e, i) => (
            <motion.div key={e.id}
              initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: (i % 4) * 0.06 }}
              className="group relative rounded-2xl overflow-hidden aspect-[3/4] border border-border">
              <img src={e.img} alt={t(`landing.exp.${e.id}.label`)} loading="lazy" decoding="async"
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
              <div className="absolute inset-0 bg-gradient-to-t from-background via-background/25 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-3">
                <span className="text-[9px] font-mono-data uppercase tracking-[0.18em] text-accent">{t(`landing.exp.${e.id}.tag`)}</span>
                <p className="text-sm font-display font-bold text-foreground leading-tight">{t(`landing.exp.${e.id}.label`)}</p>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* The story — a route rendered as chapters */}
      <section className="max-w-6xl mx-auto px-5 pb-16 md:pb-24 grid md:grid-cols-2 gap-10 items-center">
        <div>
          <div className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent">{t('landing.story.eyebrow')}</div>
          <h2 className="mt-3 text-2xl md:text-3xl font-display font-bold">{t('landing.story.title')}</h2>
          <p className="mt-3 text-sm md:text-base text-muted-foreground leading-relaxed">
            {t('landing.story.body')}
          </p>
          <button onClick={getApp} className="mt-6 inline-flex items-center gap-2 h-12 px-5 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm active:scale-[0.98] transition-transform">
            {t('landing.story.cta')} <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        <div className="rounded-3xl border border-border surface-2 p-4 sm:p-5">
          <div className="space-y-1.5">
            {CHAPTERS.map((s, i) => (
              <div key={s.id} className={`flex items-center gap-3 rounded-2xl p-3 ${s.hero ? 'border border-accent/40 bg-gradient-to-br from-accent/12 to-transparent' : 'bg-card'}`}>
                <span className="font-mono-data text-[11px] text-muted-foreground w-10 shrink-0">{s.t}</span>
                <div className="w-8 h-8 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center text-[11px] font-bold shrink-0">{i + 1}</div>
                <div className="min-w-0">
                  <p className="text-sm font-display font-bold text-foreground truncate">{t(`landing.story.${s.id}.c`)} {s.hero && <span className="text-[9px] font-mono-data uppercase tracking-wider text-accent align-middle ml-1">{t('landing.story.hero')}</span>}</p>
                  <p className="text-[11px] text-muted-foreground truncate">{t(`landing.story.${s.id}.d`)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing — the same tiers the app sells, same numbers */}
      <section className="max-w-6xl mx-auto px-5 pb-16 md:pb-24">
        <div className="flex items-end justify-between mb-6">
          <h2 className="text-2xl md:text-3xl font-display font-bold">{t('landing.pricing.title')}</h2>
          <span className="text-[11px] font-mono-data uppercase tracking-wider text-muted-foreground">{t('landing.pricing.eyebrow')}</span>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {PRICING.map((p) => (
            <div key={p.id} className={`relative rounded-3xl border p-6 ${p.featured ? 'border-accent/50 bg-gradient-to-br from-accent/12 to-transparent' : 'border-border surface-2'}`}>
              {p.featured && <span className="absolute top-5 right-5 text-[9px] font-mono-data uppercase tracking-wider text-accent bg-accent/12 border border-accent/25 rounded-full px-2 py-0.5">{t('landing.pricing.popular')}</span>}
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
        <div className="relative rounded-3xl overflow-hidden border border-accent/30 bg-gradient-to-br from-accent/15 to-transparent">
          <div className="absolute inset-0 noise opacity-40" />
          <div className="relative p-8 md:p-14 text-center">
            <h2 className="text-2xl md:text-4xl font-display font-bold tracking-tight text-balance">{t('landing.download.title')}</h2>
            <p className="mt-3 text-sm md:text-base text-muted-foreground max-w-md mx-auto">{t('landing.download.body')}</p>
            <a href={APP_STORE} target="_blank" rel="noreferrer"
              className="mt-6 h-[52px] px-6 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm inline-flex items-center gap-2 glow-accent active:scale-[0.98] transition-transform">
              <Apple className="w-4 h-4" /> {t('landing.download.ios')}
            </a>
            {/* Android really is unreleased, so this half keeps the waitlist. */}
            <p className="mt-6 text-[12px] font-semibold text-muted-foreground inline-flex items-center gap-1.5">
              <Play className="w-3.5 h-3.5" /> {t('landing.download.androidSoon')}
            </p>
            <WaitlistForm />
            <a href={BUSINESS} className="mt-6 inline-flex items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground">
              <MapPin className="w-3.5 h-3.5" /> {t('landing.download.ownVenue')}
            </a>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border/50">
        <div className="max-w-6xl mx-auto px-5 py-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <span className="font-logo text-sm">ROUTTE</span>
          <div className="flex items-center gap-5 text-[13px] text-muted-foreground">
            <a href={BUSINESS} className="hover:text-foreground">{t('landing.nav.business')}</a>
            <button onClick={() => navigate('/data')} className="hover:text-foreground">{t('landing.footer.data')}</button>
            <button onClick={() => navigate('/privacy')} className="hover:text-foreground">{t('landing.footer.privacy')}</button>
            <button onClick={() => navigate('/terms')} className="hover:text-foreground">{t('landing.footer.terms')}</button>
          </div>
          <span className="text-[11px] text-muted-foreground">{t('landing.footer.rights')}</span>
        </div>
      </footer>
    </div>
  );
};

export default Landing;
