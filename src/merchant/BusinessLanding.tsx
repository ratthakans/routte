import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { QrCode, TrendingUp, BadgeCheck, Check, ArrowRight, Store, Users, Ticket, MapPin, UtensilsCrossed } from 'lucide-react';
import heroImg from '@/assets/hero-home-new.webp';

const TYPES = [
  { id: 'activity', label: 'Activity', icon: Ticket, blurb: 'Tours, classes, experiences' },
  { id: 'place', label: 'Place', icon: MapPin, blurb: 'Attractions, shops, studios' },
  { id: 'restaurant', label: 'Restaurant', icon: UtensilsCrossed, blurb: 'Cafés, bars, eateries' },
] as const;

const HOW = [
  { icon: Store, title: 'Get listed', body: 'Claim your venue on Routte — free. Travelers discover you inside AI-planned days.' },
  { icon: QrCode, title: 'Members scan', body: 'Offer a perk. Members scan their passport at your counter to redeem — verified in seconds.' },
  { icon: TrendingUp, title: 'You grow', body: 'Track redemptions and ROI. Upgrade to appear in the Featured strip and every route.' },
];

const PLANS = [
  { name: 'Listed', price: 'Free', cadence: '', featured: false, feats: ['Claim your venue', 'Offer scan-to-save perks', 'Redemption dashboard'] },
  { name: 'Verified', price: '฿290', cadence: '/mo', featured: true, feats: ['Everything in Listed', 'Verified badge on your listing', 'Priority in AI route picks', 'Deal builder + community events'] },
  { name: 'Featured', price: '฿990', cadence: '/mo', featured: false, feats: ['Everything in Verified', 'Top of Explore “Featured partners”', 'Sponsored placement to members', 'Corporate seats for your team'] },
];

const NEWS = [
  { tag: 'New', date: 'Jul 2026', title: 'Venue insights', body: 'See your discovery funnel, ฿ saved for customers, and peak hours — 7/30/90 days.' },
  { tag: 'New', date: 'Jul 2026', title: 'Register by type', body: 'Sign up as an Activity, Place, or Restaurant so Routte lists you the right way.' },
  { tag: 'Live', date: 'Jul 2026', title: 'Scan-to-save', body: 'Members scan their passport at your counter — verified in seconds, offline-safe.' },
];

const TERMS = [
  { t: 'Free to list', d: 'Claiming your venue and offering a perk is free. Paid packages (Verified / Featured) only add reach.' },
  { t: 'You set the perk', d: 'You choose the discount or freebie and can pause or change it anytime. Members redeem by scanning their passport at your counter.' },
  { t: 'Honor confirmed redemptions', d: 'When your staff confirm a scan, please honor the perk shown. Each member is limited per your daily cap.' },
  { t: 'Fair use of data', d: 'Your dashboard shows your venue’s own activity. Aggregate city trends are anonymized and never expose individuals.' },
  { t: 'Billing', d: 'Paid packages are monthly in THB, cancel anytime; they activate after your venue is approved.' },
];

const BusinessLanding = () => {
  const navigate = useNavigate();
  const start = () => navigate('/login');
  const pick = (type: string) => {
    try { sessionStorage.setItem('routte_biz_type', type); } catch { /* ignore */ }
    navigate('/login');
  };

  return (
    <div className="min-h-dvh bg-background text-foreground overflow-x-hidden">
      {/* Nav */}
      <header className="sticky top-0 z-40 backdrop-blur-xl bg-background/70 border-b border-border/50 safe-area-top">
        <div className="max-w-5xl mx-auto flex items-center justify-between px-5 h-14">
          <div className="flex items-baseline gap-2">
            <span className="font-logo text-lg">ROUTTE</span>
            <span className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent">for business</span>
          </div>
          <div className="flex items-center gap-1">
            <a href="#pricing" className="hidden sm:inline px-3 py-2 text-[13px] text-muted-foreground hover:text-foreground transition-colors">Pricing</a>
            <a href="#terms" className="hidden sm:inline px-3 py-2 text-[13px] text-muted-foreground hover:text-foreground transition-colors">Terms</a>
            <button onClick={start} className="ml-1 px-4 h-9 rounded-full bg-gradient-accent text-accent-foreground text-[13px] font-bold flex items-center gap-1.5">
              Sign in <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative">
        <div className="absolute inset-0">
          <img src={heroImg} alt="" className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-b from-background/70 via-background/50 to-background" />
        </div>
        <div className="relative max-w-5xl mx-auto px-5 pt-16 pb-20 md:pt-28 md:pb-28">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} className="max-w-xl">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent border border-accent/30 bg-accent/10 rounded-full px-3 py-1">
              <Users className="w-3 h-3" /> Reach travelers who show up
            </div>
            <h1 className="mt-5 text-3xl md:text-5xl font-display font-bold leading-[1.05] tracking-tight text-balance">
              Put your venue on every Routte.
            </h1>
            <p className="mt-4 text-base md:text-lg text-muted-foreground max-w-lg">
              Routte plans real days out for travelers and locals. List your business, offer a scan-to-save perk, and get discovered by people already heading your way.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button onClick={start} className="h-[52px] px-6 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center gap-2 glow-accent active:scale-[0.98] transition-transform">
                <Store className="w-4 h-4" /> List your business — free
              </button>
              <a href="#pricing" className="h-[52px] px-6 rounded-2xl border border-border surface-2 font-bold text-sm flex items-center">See pricing</a>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Register — pick your business type */}
      <section className="max-w-5xl mx-auto px-5 -mt-10 relative z-10">
        <div className="rounded-3xl border border-border surface-2 p-6 md:p-8 shadow-elevated">
          <p className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent">Register your business</p>
          <h2 className="mt-2 text-xl md:text-2xl font-display font-bold">What kind of business are you?</h2>
          <div className="mt-5 grid sm:grid-cols-3 gap-3">
            {TYPES.map((t) => (
              <button key={t.id} onClick={() => pick(t.id)}
                className="text-left rounded-2xl border border-border bg-card p-4 hover:border-accent/50 transition-colors active:scale-[0.99]">
                <div className="w-10 h-10 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center mb-3"><t.icon className="w-5 h-5" /></div>
                <p className="text-base font-display font-bold text-foreground">{t.label}</p>
                <p className="text-[12px] text-muted-foreground mt-0.5">{t.blurb}</p>
                <span className="mt-3 inline-flex items-center gap-1 text-[12px] font-bold text-accent">Register <ArrowRight className="w-3.5 h-3.5" /></span>
              </button>
            ))}
          </div>
          <p className="mt-4 text-[12px] text-muted-foreground">Already registered? <button onClick={start} className="text-accent font-bold">Sign in →</button></p>
        </div>
      </section>

      {/* How it works */}
      <section className="max-w-5xl mx-auto px-5 py-16 md:py-20">
        <h2 className="text-2xl md:text-3xl font-display font-bold mb-6">How it works</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {HOW.map((h, i) => (
            <motion.div key={h.title} initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08 }}
              className="rounded-3xl border border-border surface-2 p-6">
              <div className="w-11 h-11 rounded-2xl bg-gradient-accent text-accent-foreground flex items-center justify-center"><h.icon className="w-5 h-5" /></div>
              <div className="mt-4 flex items-center gap-2">
                <span className="text-[11px] font-mono-data text-accent">0{i + 1}</span>
                <h3 className="text-lg font-display font-bold">{h.title}</h3>
              </div>
              <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">{h.body}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Scan-to-pay — get paid through Routte */}
      <section className="max-w-5xl mx-auto px-5 pb-16">
        <div className="rounded-3xl border border-accent/30 bg-gradient-to-br from-accent/12 to-transparent p-8 md:p-12 grid md:grid-cols-[1.4fr_1fr] gap-8 items-center">
          <div>
            <div className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent">New · Get paid with Routte</div>
            <h2 className="mt-3 text-2xl md:text-3xl font-display font-bold">Their passport is their wallet.</h2>
            <p className="mt-3 text-sm md:text-base text-muted-foreground leading-relaxed">
              Members save a card once. At your counter, scan their passport QR, key the bill, done — the money lands in
              your own Stripe balance instantly and pays out to your Thai bank account automatically. No card machine,
              no monthly fee: a 10% commission only on bills Routte brings you. Onboard once with Stripe (5 minutes,
              your ID + bank account) and you're live.
            </p>
          </div>
          <div className="flex items-center justify-center">
            <div className="w-40 h-40 rounded-3xl bg-background border border-border flex items-center justify-center relative">
              <span className="text-5xl font-display font-bold text-foreground tabular-nums">฿</span>
              <span className="absolute -bottom-3 px-3 py-1 rounded-full bg-gradient-accent text-accent-foreground text-[11px] font-bold">Scan · charge · paid</span>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="max-w-5xl mx-auto px-5 pb-20">
        <div className="text-center mb-8">
          <h2 className="text-2xl md:text-3xl font-display font-bold">Simple packages</h2>
          <p className="text-sm text-muted-foreground mt-2">Start free. Upgrade when you want more reach. Cancel anytime.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-3 items-start">
          {PLANS.map((p) => (
            <div key={p.name} className={`rounded-3xl border p-6 ${p.featured ? 'border-accent/60 bg-gradient-to-br from-accent/10 to-transparent ring-1 ring-accent/30' : 'border-border bg-card'}`}>
              {p.featured && <div className="inline-block text-[10px] font-bold uppercase tracking-wider text-accent bg-accent/12 border border-accent/25 rounded-full px-2.5 py-0.5 mb-3">Most popular</div>}
              <div className="flex items-center gap-2">
                <BadgeCheck className={`w-5 h-5 ${p.featured ? 'text-accent' : 'text-muted-foreground'}`} />
                <h3 className="text-lg font-display font-bold">{p.name}</h3>
              </div>
              <div className="mt-3 flex items-baseline gap-1">
                <span className="text-3xl font-display font-bold tabular-nums">{p.price}</span>
                <span className="text-sm text-muted-foreground">{p.cadence}</span>
              </div>
              <ul className="mt-4 space-y-2">
                {p.feats.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-[13px] text-foreground"><Check className="w-3.5 h-3.5 text-accent mt-0.5 shrink-0" /> {f}</li>
                ))}
              </ul>
              <button onClick={start} className={`mt-6 w-full h-12 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-transform ${p.featured ? 'bg-gradient-accent text-accent-foreground' : 'border border-border surface-2 text-foreground'}`}>
                {p.price === 'Free' ? 'Get started' : `Choose ${p.name}`}
              </button>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-muted-foreground text-center mt-6">Prices in THB. Paid plans activate after you claim your venue.</p>
      </section>

      {/* Partner updates */}
      <section className="max-w-5xl mx-auto px-5 pb-16">
        <div className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent">Partner updates</div>
        <h2 className="mt-2 text-2xl md:text-3xl font-display font-bold">What's new for partners</h2>
        <div className="mt-6 grid md:grid-cols-3 gap-4">
          {NEWS.map((n) => (
            <div key={n.title} className="rounded-2xl border border-border surface-2 p-5">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-accent bg-accent/12 border border-accent/25 rounded-full px-2 py-0.5">{n.tag}</span>
                <span className="text-[11px] font-mono-data text-muted-foreground">{n.date}</span>
              </div>
              <h3 className="mt-3 text-base font-display font-bold">{n.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground leading-relaxed">{n.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Partner terms */}
      <section id="terms" className="max-w-5xl mx-auto px-5 pb-20 scroll-mt-16">
        <div className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent">Partner terms</div>
        <h2 className="mt-2 text-2xl md:text-3xl font-display font-bold">The deal, in plain terms</h2>
        <div className="mt-6 rounded-3xl border border-border surface-2 divide-y divide-border/60 overflow-hidden">
          {TERMS.map((t) => (
            <div key={t.t} className="p-5 flex gap-3">
              <Check className="w-4 h-4 text-accent mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-display font-bold text-foreground">{t.t}</p>
                <p className="text-[13px] text-muted-foreground mt-0.5 leading-relaxed">{t.d}</p>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-4 text-[12px] text-muted-foreground">Questions? <a href="mailto:rakan.suwanphakdee@gmail.com" className="text-accent font-bold">rakan.suwanphakdee@gmail.com</a></p>
      </section>

      {/* Footer */}
      <footer className="border-t border-border/50">
        <div className="max-w-5xl mx-auto px-5 py-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <span className="font-logo text-sm">ROUTTE <span className="text-[10px] font-mono-data text-muted-foreground">for business</span></span>
          <div className="flex items-center gap-4 text-[13px]">
            <a href="#terms" className="text-muted-foreground hover:text-foreground">Terms</a>
            <button onClick={start} className="text-accent font-bold">Sign in →</button>
          </div>
          <span className="text-[11px] text-muted-foreground">© 2026 Routte</span>
        </div>
      </footer>
    </div>
  );
};

export default BusinessLanding;
