import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Sparkles, Ticket, Users, MapPin, ArrowRight, Apple, Play, Globe, ChevronRight } from 'lucide-react';
import heroImg from '@/assets/hero-home-new.webp';
import stampImg from '@/assets/stop-temple.webp';
import perkImg from '@/assets/stop-coffee.webp';

const WEB_APP = 'https://app.routte.to';
const BUSINESS = 'https://partner.routte.to';

const FEATURES = [
  { icon: Sparkles, title: 'AI story routes', body: 'Tell Routte your mood and time — get a day told as a story, not a list of pins.' },
  { icon: Ticket, title: 'Passport perks', body: 'Scan at partner venues to save. Every redemption stamps your digital passport.' },
  { icon: Users, title: 'Communities & meetups', body: 'Earn shield badges, join member events, and travel with people who move like you.' },
];

const UPDATES = [
  { tag: 'New', date: 'Jul 2026', title: 'Routte Passport + shield badges', body: 'A designable crest for every community, a travel map, and a shareable passport card.' },
  { tag: 'New', date: 'Jul 2026', title: 'Trip Pass', body: 'Just travelling for a bit? Unlock every perk for 14 days — no subscription.' },
  { tag: 'Live', date: 'Jul 2026', title: 'Scan-to-save perk network', body: 'Real discounts at partner cafés, studios and shops — verified in seconds.' },
];

const Landing = () => {
  const navigate = useNavigate();
  const open = () => navigate('/auth');

  return (
    <div className="min-h-dvh bg-background text-foreground overflow-x-hidden">
      {/* Nav */}
      <header className="sticky top-0 z-40 backdrop-blur-xl bg-background/70 border-b border-border/50 safe-area-top">
        <div className="max-w-6xl mx-auto flex items-center justify-between px-5 h-14">
          <span className="font-logo text-lg">ROUTTE</span>
          <div className="flex items-center gap-2">
            <a href={BUSINESS} className="hidden sm:inline text-[13px] text-muted-foreground hover:text-foreground transition-colors px-3 py-2">For business</a>
            <button onClick={open} className="px-4 h-9 rounded-full bg-gradient-accent text-accent-foreground text-[13px] font-bold flex items-center gap-1.5">
              Open app <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative">
        <div className="absolute inset-0">
          <img src={heroImg} alt="" className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-b from-background/60 via-background/40 to-background" />
          <div className="absolute inset-0 bg-gradient-to-r from-background/70 to-transparent" />
        </div>
        <div className="relative max-w-6xl mx-auto px-5 pt-20 pb-24 md:pt-32 md:pb-36">
          <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent border border-accent/30 bg-accent/10 rounded-full px-3 py-1">
              <Sparkles className="w-3 h-3" /> AI travel, told as a story
            </div>
            <h1 className="mt-5 text-4xl md:text-6xl font-display font-bold leading-[1.05] tracking-tight text-balance">
              Every day is<br /> a story.
            </h1>
            <p className="mt-4 text-base md:text-lg text-muted-foreground max-w-lg">
              Routte turns your mood and your hours into a route worth living — with real perks, a passport that remembers every city, and people to meet along the way.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button onClick={open} className="h-[52px] px-6 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center gap-2 glow-accent active:scale-[0.98] transition-transform">
                <Globe className="w-4 h-4" /> Open Routte — it's free
              </button>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 h-11 px-4 rounded-xl border border-border surface-2 text-[12px] font-semibold text-muted-foreground"><Apple className="w-4 h-4" /> iOS soon</span>
                <span className="inline-flex items-center gap-1.5 h-11 px-4 rounded-xl border border-border surface-2 text-[12px] font-semibold text-muted-foreground"><Play className="w-4 h-4" /> Android soon</span>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Features */}
      <section className="max-w-6xl mx-auto px-5 py-16 md:py-24">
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

      {/* Passport showcase */}
      <section className="max-w-6xl mx-auto px-5 pb-16 md:pb-24">
        <div className="grid md:grid-cols-2 gap-6 items-center rounded-[28px] border border-border overflow-hidden bg-gradient-to-br from-accent/10 to-transparent">
          <div className="p-8 md:p-12">
            <div className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent">The Routte Passport</div>
            <h2 className="mt-3 text-2xl md:text-3xl font-display font-bold">One card that remembers every trip.</h2>
            <p className="mt-3 text-sm md:text-base text-muted-foreground leading-relaxed">
              Every city stamps your passport. Every perk you scan adds to your savings. Earn shield badges from the communities you join — then share the whole thing in one tap.
            </p>
            <button onClick={open} className="mt-6 inline-flex items-center gap-2 h-12 px-5 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm active:scale-[0.98] transition-transform">
              Start your passport <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="relative h-64 md:h-80">
            <img src={stampImg} alt="" className="absolute inset-0 w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-r from-background/40 to-transparent md:from-background/20" />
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

      {/* Download band */}
      <section className="max-w-6xl mx-auto px-5 pb-20">
        <div className="relative rounded-[28px] overflow-hidden border border-border">
          <img src={perkImg} alt="" className="absolute inset-0 w-full h-full object-cover" />
          <div className="absolute inset-0 bg-background/80 backdrop-blur-[2px]" />
          <div className="relative p-8 md:p-14 text-center">
            <h2 className="text-2xl md:text-4xl font-display font-bold tracking-tight text-balance">Your next day out is 30 seconds away.</h2>
            <p className="mt-3 text-sm md:text-base text-muted-foreground max-w-md mx-auto">Open Routte in your browser now — the iOS and Android apps are on the way.</p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button onClick={open} className="h-[52px] px-6 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center gap-2 glow-accent">
                <Globe className="w-4 h-4" /> Open Routte
              </button>
              <a href={BUSINESS} className="h-[52px] px-6 rounded-2xl border border-border surface-2 font-bold text-sm flex items-center gap-2">
                <MapPin className="w-4 h-4" /> List your business
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border/50">
        <div className="max-w-6xl mx-auto px-5 py-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <span className="font-logo text-sm">ROUTTE</span>
          <div className="flex items-center gap-5 text-[13px] text-muted-foreground">
            <a href={BUSINESS} className="hover:text-foreground">For business</a>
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
