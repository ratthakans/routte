import { useState, useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { Sparkles, Ticket, Users, MapPin, ArrowRight, Apple, Play, ChevronRight, QrCode, TrendingUp, Check, Loader2, Store } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { getStoredRef, captureRef } from '@/lib/referral';
import heroImg from '@/assets/hero-home-new.webp';
import Shield from '@/components/Shield';

/** Capture demand while the app is download-only — no more dead-end store chips. */
const WaitlistForm = () => {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async () => {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { toast.error('Enter a valid email.'); return; }
    setBusy(true);
    captureRef(window.location.search); // carry any ?ref= into the waitlist
    const platform = /iPhone|iPad|iPod/i.test(navigator.userAgent) ? 'ios'
      : /Android/i.test(navigator.userAgent) ? 'android' : 'web';
    const { data, error } = await (supabase.rpc as any)('join_waitlist', { p_email: email, p_platform: platform, p_ref: getStoredRef() || null });
    setBusy(false);
    if (error || !data?.ok) { toast.error('Could not sign up — try again.'); return; }
    setDone(true);
  };

  if (done) return (
    <div className="mt-6 inline-flex items-center gap-2 h-12 px-5 rounded-2xl border border-accent/40 bg-accent/10 text-accent font-semibold text-sm">
      <Check className="w-4 h-4" /> You're on the list — we'll email you the day it drops.
    </div>
  );

  return (
    <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-2 max-w-md mx-auto">
      <input
        value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="you@email.com"
        onKeyDown={(e) => e.key === 'Enter' && submit()}
        className="w-full sm:flex-1 h-12 px-4 rounded-2xl border border-border surface-2 text-sm text-foreground outline-none focus:border-accent"
      />
      <button onClick={submit} disabled={busy}
        className="w-full sm:w-auto h-12 px-6 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-60">
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />} Notify me
      </button>
    </div>
  );
};

const BUSINESS = 'https://partner.routte.to';

const FEATURES = [
  { icon: Sparkles, title: 'AI story routes', body: 'Tell Routte your mood and your hours — get a day told as a story, not a list of pins. Six chapters with a hero moment, ready in under a minute.' },
  { icon: Ticket, title: 'Passport perks', body: 'Show your passport QR at partner venues to save real baht. Your passport keeps a running total of everything you\'ve saved.' },
  { icon: Sparkles, title: 'Multi-day trips', body: 'Plan 2–3 days in one go. Each day continues the story — no repeated places, and day two remembers what you saw on day one.' },
  { icon: Ticket, title: 'Scan-to-pay', body: 'Save a card once, then pay the bill at partner venues with the same passport QR. Charged in one tap, receipt on your phone.' },
  { icon: Users, title: 'Communities & meetups', body: 'Earn badges, join member events, and meet people who travel like you.' },
  { icon: Sparkles, title: 'AI concierge', body: 'ORIONS VÆST — a local fixer in your pocket. Visa runs, work cafés, where tonight is actually good. Answers from live city data.' },
];

const CHAPTERS = [
  { t: '08:00', c: 'First Light', d: 'Doi Suthep before the crowds', hero: false },
  { t: '10:30', c: 'Slow Coffee', d: 'A Nimman roaster, corner table', hero: false },
  { t: '13:00', c: 'Market Wander', d: 'Warorot, mango sticky rice', hero: false },
  { t: '16:30', c: 'Golden Hush', d: 'Rooftop as the light turns', hero: true },
];

const UPDATES = [
  { tag: 'New', date: 'Jul 2026', title: 'Scan-to-pay at partner venues', body: 'Pay the bill with your passport QR — card charged in one tap, no cash, no card machine.' },
  { tag: 'New', date: 'Jul 2026', title: 'Multi-day trips', body: 'Two or three days planned as one continuing story — day two never repeats day one.' },
  { tag: 'New', date: 'Jul 2026', title: 'Trip Pass', body: 'Here for a short trip? Unlock every perk for 14 days — no subscription.' },
  { tag: 'Live', date: 'Jul 2026', title: 'Scan-to-save perk network', body: 'Real discounts at partner cafés, studios and shops — verified in seconds.' },
];

// Matches the in-app Routter tier crest exactly (see badges table: 🌏 gold enamel).
const ROUTTER = { shape: 'heater' as const, color: '#f97316', finish: 'enamel' as const, rim: 'gold' as const, emblem: '🌏' };

// Mirrors src/lib/billing.ts TIER_FEATURES + live Stripe prices — keep in sync.
const PRICING = [
  { name: 'Visitor', price: 'Free', cadence: '', pitch: 'Start the story', points: ['3 AI story routes / month', 'Passport that tracks your savings', 'Communities & meetups'] },
  { name: 'Trip Pass', price: '฿199', cadence: 'once · 14 days', pitch: 'Here for a week or two', points: ['Unlimited routes for 14 days', 'Every partner perk', 'No subscription'] },
  { name: 'Routter', price: '฿249', cadence: '/month', pitch: 'Living the season here', points: ['Unlimited AI story routes', 'Every partner perk (scan to save)', 'City guides + AI concierge'] },
  { name: 'Vanguard', price: '฿690', cadence: '/month', pitch: 'The city is your office', points: ['Everything in Routter', 'Bigger, exclusive partner perks', 'Priority concierge + booking help'] },
];

/** The passport artifact — the same object the app renders, used as the hero visual. */
const PassportArtifact = () => (
  <div className="relative mx-auto w-full max-w-[380px]">
    <div className="relative z-10 rounded-3xl overflow-hidden border border-border shadow-elevated" style={{ transform: 'rotate(-2deg)' }}>
      <div className="absolute inset-0 bg-gradient-to-br from-accent/25 via-background to-background" />
      <div className="absolute inset-0 noise opacity-60" />
      <div className="relative p-6">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-mono-data uppercase tracking-[0.28em] text-accent">Routte Passport</span>
          <span className="text-[10px] font-mono-data text-muted-foreground">LVL 7</span>
        </div>
        <div className="flex items-center gap-4 mt-4">
          <div className="w-11 shrink-0"><Shield design={ROUTTER} name="Routter" /></div>
          <div>
            <p className="text-xl font-display font-bold text-foreground">Routter</p>
            <p className="text-[12px] text-muted-foreground italic">“Living here”</p>
          </div>
        </div>
        <div className="mt-5 rounded-2xl border border-accent/25 bg-accent/10 p-4 flex items-center justify-between">
          <span className="text-[11px] text-muted-foreground flex items-center gap-1.5"><TrendingUp className="w-3.5 h-3.5 text-accent" /> Saved so far</span>
          <span className="text-2xl font-display font-bold text-accent tabular-nums">฿12,480</span>
        </div>
        <p className="text-[9px] font-mono-data uppercase tracking-[0.2em] text-muted-foreground mt-5 mb-2">Your badges</p>
        <div className="flex flex-wrap gap-2">
          {[
            { emblem: '🌏', name: 'Routter', color: '#f97316' },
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

/** Mini phone frame for the "Inside the app" showcase — pure CSS, no screenshots. */
const PhoneShell = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="snap-center shrink-0 w-[240px] md:w-auto">
    <div className="rounded-[2rem] border border-border bg-card overflow-hidden shadow-elevated">
      <div className="pt-3 pb-2 flex justify-center"><span className="w-16 h-1.5 rounded-full bg-border" /></div>
      <div className="px-4 pb-5 min-h-[300px]">{children}</div>
    </div>
    <p className="mt-3 text-center text-[11px] font-mono-data uppercase tracking-[0.2em] text-muted-foreground">{label}</p>
  </div>
);

const ScreenHome = () => (
  <div>
    <p className="text-[11px] text-muted-foreground">Good morning, Mai</p>
    <p className="mt-1 text-lg font-display font-bold leading-tight">Today's story<br />starts here.</p>
    <p className="mt-1 text-[11px] text-muted-foreground">Chiang Mai · clear skies · 31°</p>
    <div className="mt-4 flex gap-1.5">
      {['1 day', '2 days', '3 days'].map((d, i) => (
        <span key={d} className={`text-[10px] font-semibold rounded-full px-2.5 py-1 border ${i === 0 ? 'border-accent/40 bg-accent/10 text-accent' : 'border-border surface-2 text-muted-foreground'}`}>{d}</span>
      ))}
    </div>
    <div className="mt-4 h-11 rounded-2xl bg-gradient-accent text-accent-foreground text-[12px] font-bold flex items-center justify-center gap-1.5">
      <Sparkles className="w-3.5 h-3.5" /> Create Routte
    </div>
    <div className="mt-3 rounded-2xl border border-border surface-2 p-3">
      <p className="text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground">Mood</p>
      <p className="text-[12px] font-semibold mt-0.5">Slow morning, golden evening</p>
    </div>
  </div>
);

const ScreenTrip = () => (
  <div>
    <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent">Chapter 2 of 6</p>
    <div className="mt-2 flex gap-1">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={`h-1 flex-1 rounded-full ${i < 2 ? 'bg-accent' : 'bg-border'}`} />
      ))}
    </div>
    <div className="mt-4 rounded-2xl border border-border surface-2 p-3">
      <div className="flex items-center justify-between">
        <span className="font-mono-data text-[11px] text-muted-foreground">10:30</span>
        <span className="text-[9px] font-mono-data uppercase tracking-wider text-muted-foreground">45 min</span>
      </div>
      <p className="mt-1 text-sm font-display font-bold">Slow Coffee</p>
      <p className="text-[11px] text-muted-foreground">A Nimman roaster, corner table</p>
      <p className="mt-2 text-[10px] text-muted-foreground flex items-center gap-1"><MapPin className="w-3 h-3" /> 6 min walk from you</p>
    </div>
    <div className="mt-3 h-11 rounded-2xl bg-gradient-accent text-accent-foreground text-[12px] font-bold flex items-center justify-center gap-1.5">
      Done, next <ChevronRight className="w-3.5 h-3.5" />
    </div>
    <p className="mt-3 text-[10px] text-muted-foreground text-center">Up next · Market Wander, 13:00</p>
  </div>
);

const ScreenPassport = () => (
  <div>
    <div className="flex items-center justify-between">
      <span className="text-[9px] font-mono-data uppercase tracking-[0.24em] text-accent">Passport</span>
      <span className="text-[9px] font-mono-data text-muted-foreground">LVL 7</span>
    </div>
    <div className="mt-3 flex items-center gap-2.5">
      <span className="w-9 h-9 rounded-full flex items-center justify-center text-base shrink-0"
        style={{ backgroundColor: '#f9731622', boxShadow: 'inset 0 0 0 1px #f9731655' }}>🌏</span>
      <div>
        <p className="text-sm font-display font-bold leading-tight">Routter</p>
        <p className="text-[10px] text-muted-foreground italic">“Living here”</p>
      </div>
    </div>
    <div className="mt-3 rounded-2xl border border-accent/25 bg-accent/10 p-3 flex items-center justify-between">
      <span className="text-[10px] text-muted-foreground flex items-center gap-1"><TrendingUp className="w-3 h-3 text-accent" /> Saved</span>
      <span className="text-lg font-display font-bold text-accent tabular-nums">฿12,480</span>
    </div>
    <p className="mt-3 text-[9px] font-mono-data uppercase tracking-[0.2em] text-muted-foreground">Badges</p>
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      {[{ e: '🌏', n: 'Routter' }, { e: '☕', n: 'Coffee Club' }, { e: '🌙', n: 'Night Owl' }].map((b) => (
        <span key={b.n} className="inline-flex items-center gap-1 pl-1.5 pr-2 py-0.5 rounded-full bg-secondary/60 border border-border text-[10px] font-semibold">
          <span className="text-[11px] leading-none">{b.e}</span>{b.n}
        </span>
      ))}
    </div>
  </div>
);

const ScreenPay = () => (
  <div>
    <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-muted-foreground">Scan-to-pay</p>
    <div className="mt-3 rounded-2xl border border-border surface-2 p-3 text-center">
      <p className="text-[11px] text-muted-foreground">Slow Bar Nimman</p>
      <p className="mt-1 text-2xl font-display font-bold tabular-nums">฿420</p>
      <p className="mt-0.5 text-[10px] text-muted-foreground">Visa ·· 4242</p>
    </div>
    <div className="mt-3 flex justify-center">
      <div className="w-16 h-16 rounded-2xl bg-background border border-border flex items-center justify-center">
        <QrCode className="w-9 h-9 text-foreground" />
      </div>
    </div>
    <div className="mt-3 h-11 rounded-2xl bg-gradient-accent text-accent-foreground text-[12px] font-bold flex items-center justify-center gap-1.5">
      <Check className="w-3.5 h-3.5" /> Pay ฿420
    </div>
    <p className="mt-2 text-[10px] text-muted-foreground text-center">Receipt lands on your phone.</p>
  </div>
);

/** The signature moment — the italic word breathes through the ways a day can be told. */
const STORY_WORDS = ['a story.', 'a route.', 'a ritual.', 'a chapter.', 'a memory.'];
const RotatingWord = () => {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((v) => (v + 1) % STORY_WORDS.length), 3400);
    return () => clearInterval(t);
  }, []);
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
          {STORY_WORDS[i]}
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
  // Routte is app-only — routte.to promotes the download, it doesn't open the web app.
  const getApp = () => document.getElementById('download')?.scrollIntoView({ behavior: 'smooth' });

  return (
    <div className="min-h-dvh bg-background text-foreground overflow-x-hidden">
      {/* Nav */}
      <header className="sticky top-0 z-40 backdrop-blur-xl bg-background/70 border-b border-border/50 safe-area-top">
        <div className="max-w-6xl mx-auto flex items-center justify-between px-5 h-14">
          <span className="font-logo text-lg">ROUTTE</span>
          <div className="flex items-center gap-2">
            <a href={BUSINESS} className="hidden sm:inline text-[13px] text-muted-foreground hover:text-foreground transition-colors px-3 py-2">For business</a>
            <button onClick={getApp} className="px-4 h-9 rounded-full bg-gradient-accent text-accent-foreground text-[13px] font-bold flex items-center gap-1.5">
              Get the app <ArrowRight className="w-3.5 h-3.5" />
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
              <Sparkles className="w-3 h-3" /> AI travel, told as a story
            </div>
            <h1 className="mt-5 text-4xl md:text-6xl font-display font-bold leading-[1.05] tracking-tight text-balance">
              Every day is<br /><RotatingWord />
            </h1>
            <p className="mt-4 text-base md:text-lg text-muted-foreground max-w-lg">
              Routte turns your mood and your hours into a route worth living — with real perks, and a passport that remembers every city you've been.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button onClick={getApp} className="h-[52px] px-6 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center gap-2 glow-accent active:scale-[0.98] transition-transform">
                <Apple className="w-4 h-4" /> Get the app — free
              </button>
              <span className="inline-flex items-center gap-1.5 h-11 px-4 rounded-xl border border-border surface-2 text-[12px] font-semibold text-muted-foreground">
                iOS &amp; Android · coming soon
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

      {/* The story — a route rendered as chapters */}
      <section className="max-w-6xl mx-auto px-5 py-16 md:py-24 grid md:grid-cols-2 gap-10 items-center">
        <div>
          <div className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent">The day, as a story</div>
          <h2 className="mt-3 text-2xl md:text-3xl font-display font-bold">Six chapters, not fifteen pins.</h2>
          <p className="mt-3 text-sm md:text-base text-muted-foreground leading-relaxed">
            Every Routte reads like a short story with an arc — timed to the light, paced to your energy, with one signature moment. Open hours, travel legs and your taste are all handled for you.
          </p>
          <button onClick={getApp} className="mt-6 inline-flex items-center gap-2 h-12 px-5 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm active:scale-[0.98] transition-transform">
            Get the app <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        <div className="rounded-3xl border border-border surface-2 p-4 sm:p-5">
          <div className="space-y-1.5">
            {CHAPTERS.map((s, i) => (
              <div key={s.c} className={`flex items-center gap-3 rounded-2xl p-3 ${s.hero ? 'border border-accent/40 bg-gradient-to-br from-accent/12 to-transparent' : 'bg-card'}`}>
                <span className="font-mono-data text-[11px] text-muted-foreground w-10 shrink-0">{s.t}</span>
                <div className="w-8 h-8 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center text-[11px] font-bold shrink-0">{i + 1}</div>
                <div className="min-w-0">
                  <p className="text-sm font-display font-bold text-foreground truncate">{s.c} {s.hero && <span className="text-[9px] font-mono-data uppercase tracking-wider text-accent align-middle ml-1">hero</span>}</p>
                  <p className="text-[11px] text-muted-foreground truncate">{s.d}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Inside the app — stylized screens, not screenshots */}
      <section className="max-w-6xl mx-auto px-5 pb-16 md:pb-24">
        <div className="mb-8">
          <div className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent">Inside the app</div>
          <h2 className="mt-3 text-2xl md:text-3xl font-display font-bold">The four screens you'll live in.</h2>
        </div>
        <div className="flex gap-4 overflow-x-auto snap-x snap-mandatory no-scrollbar -mx-5 px-5 pb-2 md:grid md:grid-cols-4 md:overflow-visible md:mx-0 md:px-0 md:pb-0">
          <PhoneShell label="Today's story"><ScreenHome /></PhoneShell>
          <PhoneShell label="On the route"><ScreenTrip /></PhoneShell>
          <PhoneShell label="Your passport"><ScreenPassport /></PhoneShell>
          <PhoneShell label="Pay the bill"><ScreenPay /></PhoneShell>
        </div>
      </section>

      {/* Features */}
      <section className="max-w-6xl mx-auto px-5 pb-16 md:pb-24">
        <div className="grid gap-4 md:grid-cols-3">
          {FEATURES.map((f, i) => (
            <motion.div key={f.title} initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08 }}
              className="rounded-3xl border border-border surface-2 p-6">
              <div className="w-11 h-11 rounded-2xl bg-gradient-accent text-accent-foreground flex items-center justify-center"><f.icon className="w-5 h-5" /></div>
              <h3 className="mt-4 text-lg font-display font-bold">{f.title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">{f.body}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Scan-to-save proof */}
      <section className="max-w-6xl mx-auto px-5 pb-16 md:pb-24">
        <div className="rounded-3xl border border-border overflow-hidden bg-gradient-to-br from-accent/10 to-transparent p-8 md:p-12 grid md:grid-cols-[1.4fr_1fr] gap-8 items-center">
          <div>
            <div className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent">Real savings, not points</div>
            <h2 className="mt-3 text-2xl md:text-3xl font-display font-bold">Show your passport. Scan. Save.</h2>
            <p className="mt-3 text-sm md:text-base text-muted-foreground leading-relaxed">
              Partner venues appear inside your route. Flash your passport QR at the counter and the discount is applied on the spot — no coupons, no screenshots. Your passport keeps the running total.
            </p>
          </div>
          <div className="flex items-center justify-center">
            <div className="w-40 h-40 rounded-3xl bg-background border border-border flex items-center justify-center relative">
              <QrCode className="w-24 h-24 text-foreground" />
              <span className="absolute -bottom-3 px-3 py-1 rounded-full bg-gradient-accent text-accent-foreground text-[11px] font-bold">฿30 saved</span>
            </div>
          </div>
        </div>
      </section>

      {/* What's new */}
      <section className="max-w-6xl mx-auto px-5 pb-16 md:pb-24">
        <div className="flex items-end justify-between mb-6">
          <h2 className="text-2xl md:text-3xl font-display font-bold">What's new</h2>
          <span className="text-[11px] font-mono-data uppercase tracking-wider text-muted-foreground">Updates</span>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {UPDATES.map((u) => (
            <div key={u.title} className="rounded-3xl border border-border bg-card p-6">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-accent bg-accent/12 border border-accent/25 rounded-full px-2.5 py-0.5">{u.tag}</span>
                <span className="text-[11px] text-muted-foreground font-mono-data">{u.date}</span>
              </div>
              <h3 className="mt-3 text-base font-display font-bold">{u.title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">{u.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing — the same tiers the app sells, same numbers */}
      <section className="max-w-6xl mx-auto px-5 pb-16 md:pb-24">
        <div className="flex items-end justify-between mb-6">
          <h2 className="text-2xl md:text-3xl font-display font-bold">One story, four ways in</h2>
          <span className="text-[11px] font-mono-data uppercase tracking-wider text-muted-foreground">Pricing</span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PRICING.map((p) => (
            <div key={p.name} className={`rounded-3xl border p-6 ${p.name === 'Trip Pass' ? 'border-accent/50 bg-gradient-to-br from-accent/12 to-transparent' : 'border-border surface-2'}`}>
              <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent">{p.pitch}</p>
              <h3 className="mt-2 text-lg font-display font-bold">{p.name}</h3>
              <p className="mt-1 text-2xl font-display font-bold tabular-nums">
                {p.price}<span className="text-xs text-muted-foreground font-normal"> {p.cadence}</span>
              </p>
              <ul className="mt-4 space-y-1.5">
                {p.points.map((pt) => (
                  <li key={pt} className="text-[13px] text-muted-foreground leading-relaxed flex gap-2">
                    <span className="text-accent">·</span>{pt}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* For business — cross-sell to partner.routte.to */}
      <section className="max-w-6xl mx-auto px-5 pb-16 md:pb-24">
        <div className="rounded-3xl border border-border bg-card p-8 md:p-12">
          <div className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent">Routte for business</div>
          <div className="mt-3 grid md:grid-cols-[1.2fr_1fr] gap-8 items-center">
            <div>
              <h2 className="text-2xl md:text-3xl font-display font-bold">Own a café, studio, or bar?</h2>
              <p className="mt-3 text-sm md:text-base text-muted-foreground leading-relaxed">
                Put your venue on every Routte — travelers discover you inside AI-planned days.
              </p>
              <ul className="mt-5 space-y-2">
                {[
                  'Free to list — claim your venue and offer a perk at no cost',
                  'Scan-to-save perks — members redeem at your counter, verified in seconds',
                  'Scan-to-pay — money lands in your Stripe balance instantly, paid out to your Thai bank automatically',
                ].map((v) => (
                  <li key={v} className="flex items-start gap-2 text-[13px] text-muted-foreground leading-relaxed">
                    <Check className="w-3.5 h-3.5 text-accent mt-0.5 shrink-0" /> {v}
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-col items-start md:items-center gap-3">
              <a href={`${BUSINESS}/#register`}
                className="h-[52px] px-6 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm inline-flex items-center gap-2 active:scale-[0.98] transition-transform">
                <Store className="w-4 h-4" /> List your business — free
              </a>
              <a href={BUSINESS} className="text-[13px] text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
                See partner pricing <ChevronRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Download band */}
      <section id="download" className="max-w-6xl mx-auto px-5 pb-20 scroll-mt-20">
        <div className="relative rounded-3xl overflow-hidden border border-accent/30 bg-gradient-to-br from-accent/15 to-transparent">
          <div className="absolute inset-0 noise opacity-40" />
          <div className="relative p-8 md:p-14 text-center">
            <h2 className="text-2xl md:text-4xl font-display font-bold tracking-tight text-balance">Get Routte on your phone.</h2>
            <p className="mt-3 text-sm md:text-base text-muted-foreground max-w-md mx-auto">Routte lives in the app — the iOS and Android apps are launching soon. Drop your email and we'll tell you the day they land.</p>
            <WaitlistForm />
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-[12px] text-muted-foreground/70">
              <span className="inline-flex items-center gap-1.5"><Apple className="w-3.5 h-3.5" /> App Store</span>
              <span>·</span>
              <span className="inline-flex items-center gap-1.5"><Play className="w-3.5 h-3.5" /> Google Play</span>
              <span className="text-[10px] font-mono-data uppercase tracking-wider text-accent">soon</span>
            </div>
            <a href={BUSINESS} className="mt-5 inline-flex items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground">
              <MapPin className="w-3.5 h-3.5" /> Own a venue? List your business →
            </a>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border/50">
        <div className="max-w-6xl mx-auto px-5 py-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <span className="font-logo text-sm">ROUTTE</span>
          <div className="flex items-center gap-5 text-[13px] text-muted-foreground">
            <a href={BUSINESS} className="hover:text-foreground">For business</a>
            <button onClick={() => navigate('/data')} className="hover:text-foreground">Data</button>
            <button onClick={() => navigate('/privacy')} className="hover:text-foreground">Privacy</button>
            <button onClick={() => navigate('/terms')} className="hover:text-foreground">Terms</button>
          </div>
          <span className="text-[11px] text-muted-foreground">© 2026 Routte</span>
        </div>
      </footer>
    </div>
  );
};

export default Landing;
