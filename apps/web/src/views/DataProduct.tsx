'use client';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, Building2, TrendingUp, MapPin, Clock, ShieldCheck, Database,
  LineChart, Boxes, Check, Loader2, Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import PageMeta from '@/components/seo/PageMeta';

// Loaded on submit, not on page load, so the Supabase client stays out of the page's first paint.
const rpc = async (name: string, args?: Record<string, unknown>) => {
  const { supabase } = await import('@/integrations/supabase/client');
  return (supabase as unknown as { rpc: (fn: string, a?: object) => Promise<{ data: { ok?: boolean } | null; error: { message?: string } | null }> }).rpc(name, args);
};

// Illustrative snapshot — real figures are shared under NDA. Numbers are relative.
const SAMPLE_CITIES = [
  { city: 'Bangkok', v: 100 },
  { city: 'Chiang Mai', v: 74 },
  { city: 'Phuket', v: 61 },
  { city: 'Krabi', v: 43 },
  { city: 'Pai', v: 28 },
];

const INSIDE = [
  { icon: Building2, title: 'City demand index', body: 'Where travellers actually go, week over week — normalized so you can rank and compare markets.' },
  { icon: Boxes, title: 'Category & mood trends', body: 'What’s rising and cooling — cafés, viewpoints, nightlife, wellness — by city and season.' },
  { icon: TrendingUp, title: 'Redemption & spend signal', body: 'Confirmed perk redemptions and baht-saved as a live proxy for on-the-ground commercial activity.' },
  { icon: Clock, title: 'Flow by time of day', body: 'When demand peaks — morning, afternoon, golden hour, night — to plan staffing, events and inventory.' },
];

const PLANS = [
  { id: 'snapshot', name: 'Snapshot report', price: '฿15,000', unit: 'per city / quarter', points: ['One-off PDF + CSV', 'Demand + category ranking', 'Peak-hour breakdown'] },
  { id: 'trends', name: 'Trends subscription', price: '฿9,000', unit: 'per month', points: ['Weekly snapshots', 'CSV export', 'Up to 5 cities', 'Quarter-over-quarter deltas'], featured: true },
  { id: 'api', name: 'Market API', price: 'Custom', unit: 'annual', points: ['Real-time endpoints', 'All cities', 'Your BI tools & models', 'SLA + support'] },
];

const DataProduct = () => {
  const [plan, setPlan] = useState<string>('trends');
  const [org, setOrg] = useState('');
  const [email, setEmail] = useState('');
  const [contact, setContact] = useState('');
  const [useCase, setUseCase] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async () => {
    if (!org.trim()) { toast.error('Add your organization.'); return; }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { toast.error('Add a valid work email.'); return; }
    setBusy(true);
    const { data, error } = await rpc('request_data_access', {
      p_org: org, p_email: email, p_contact: contact || null, p_use_case: useCase || null, p_plan: plan,
    });
    setBusy(false);
    if (error || !data?.ok) { toast.error(error?.message === 'email_invalid' ? 'That email looks off.' : 'Could not send — try again.'); return; }
    setDone(true);
  };

  const smax = Math.max(...SAMPLE_CITIES.map((c) => c.v));

  return (
    <div className="min-h-dvh bg-background text-foreground overflow-x-hidden">
      <PageMeta
        path="/data"
        noindex
        title="Routte Data — where Thailand actually moves"
        description="Anonymised, aggregate travel demand for Thailand — city demand, category trends, spend signal and time-of-day flow — for tourism boards, hospitality and research."
      />
      {/* Nav */}
      <header className="sticky top-0 z-40 backdrop-blur-xl bg-background/70 border-b border-border/50 safe-area-top">
        <div className="max-w-6xl mx-auto flex items-center justify-between px-5 h-14">
          <Link to="/" className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="w-4 h-4" /> <span className="font-logo text-lg text-foreground">ROUTTE</span>
          </Link>
          <a href="#request" className="px-4 h-9 rounded-full bg-gradient-accent text-accent-foreground text-[13px] font-bold flex items-center">Request access</a>
        </div>
      </header>

      {/* Hero */}
      <section className="max-w-6xl mx-auto px-5 pt-16 pb-14 md:pt-24 grid md:grid-cols-2 gap-12 items-center">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent border border-accent/30 bg-accent/10 rounded-full px-3 py-1">
            <Database className="w-3 h-3" /> Routte Data
          </div>
          <h1 className="mt-5 text-4xl md:text-5xl font-display font-bold leading-[1.06] tracking-tight text-balance">
            Where Thailand actually moves.
          </h1>
          <p className="mt-4 text-base md:text-lg text-muted-foreground max-w-lg">
            Anonymized, real-time travel demand from thousands of AI-planned days — city by city, category by category, hour by hour. Built for tourism boards, hospitality chains, and real estate.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            {['Tourism boards', 'Hotel & F&B chains', 'Retail & real estate', 'Investors'].map((t) => (
              <span key={t} className="text-[12px] px-3 py-1.5 rounded-full border border-border surface-2 text-muted-foreground">{t}</span>
            ))}
          </div>
        </div>

        {/* Sample snapshot */}
        <div className="rounded-3xl border border-border surface-2 p-6 shadow-elevated">
          <div className="flex items-center justify-between mb-4">
            <span className="text-[10px] font-mono-data uppercase tracking-[0.24em] text-muted-foreground">Demand by city</span>
            <span className="text-[10px] font-mono-data text-accent">index</span>
          </div>
          <div className="space-y-3">
            {SAMPLE_CITIES.map((c) => (
              <div key={c.city}>
                <div className="flex items-center justify-between text-[12px] mb-1">
                  <span className="text-foreground">{c.city}</span>
                  <span className="tabular-nums text-muted-foreground">{c.v}</span>
                </div>
                <div className="h-2.5 rounded-full bg-secondary/50 overflow-hidden">
                  <div className="h-full rounded-full bg-gradient-accent" style={{ width: `${(c.v / smax) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[10px] text-muted-foreground/70">Illustrative — live figures shared under NDA.</p>
        </div>
      </section>

      {/* What's inside */}
      <section className="max-w-6xl mx-auto px-5 py-14 border-t border-border/50">
        <div className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent">What's inside</div>
        <h2 className="mt-3 text-2xl md:text-3xl font-display font-bold">Signal you can’t buy anywhere else.</h2>
        <div className="mt-8 grid sm:grid-cols-2 gap-4">
          {INSIDE.map((f) => (
            <div key={f.title} className="rounded-2xl border border-border surface-2 p-5">
              <div className="w-10 h-10 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center mb-3"><f.icon className="w-5 h-5" /></div>
              <h3 className="text-base font-display font-bold">{f.title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing */}
      <section className="max-w-6xl mx-auto px-5 py-14 border-t border-border/50">
        <div className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent">Plans</div>
        <h2 className="mt-3 text-2xl md:text-3xl font-display font-bold">Buy a snapshot, or plug in the feed.</h2>
        <div className="mt-8 grid md:grid-cols-3 gap-4">
          {PLANS.map((p) => (
            <button key={p.id} onClick={() => { setPlan(p.id); document.getElementById('request')?.scrollIntoView({ behavior: 'smooth' }); }}
              className={`text-left rounded-2xl border p-6 transition-colors ${p.featured ? 'border-accent/60 bg-gradient-to-br from-accent/10 to-transparent' : 'border-border surface-2 hover:border-accent/40'}`}>
              {p.featured && <span className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent">Most popular</span>}
              <h3 className="text-lg font-display font-bold mt-1">{p.name}</h3>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-2xl font-display font-bold text-accent tabular-nums">{p.price}</span>
                <span className="text-[12px] text-muted-foreground">{p.unit}</span>
              </div>
              <ul className="mt-4 space-y-2">
                {p.points.map((pt) => (
                  <li key={pt} className="flex items-start gap-2 text-[13px] text-muted-foreground"><Check className="w-3.5 h-3.5 text-accent mt-0.5 shrink-0" /> {pt}</li>
                ))}
              </ul>
            </button>
          ))}
        </div>
      </section>

      {/* Live API preview */}
      <section className="max-w-6xl mx-auto px-5 py-14 border-t border-border/50">
        <div className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent">For developers</div>
        <h2 className="mt-3 text-2xl md:text-3xl font-display font-bold">One endpoint. Your BI stack.</h2>
        <p className="mt-3 text-sm text-muted-foreground max-w-2xl">Approved partners get a key and pull the anonymized aggregate straight into dashboards, models, and planning tools — no scraping, no PII.</p>
        <div className="mt-5 rounded-2xl border border-border bg-[#0b0e14] p-5 overflow-x-auto">
          <pre className="text-[12.5px] leading-relaxed font-mono-data text-muted-foreground"><span className="text-accent">curl</span> -H <span className="text-foreground">"x-api-key: rtk_live_…"</span> \{'\n'}  <span className="text-foreground">"https://api.routte.to/data-api?days=30&k=25"</span></pre>
          <pre className="mt-3 text-[12px] leading-relaxed font-mono-data text-muted-foreground/80">{`{ "ok": true, "plan": "api", "report": {
    "totals": { "trips": …, "baht_saved": …, "active_users": … },
    "top_cities": [ { "city": "Bangkok", "activity": … } ],
    "engagement": { … }, "daypart": { … }, "transport": { … }
} }`}</pre>
        </div>
      </section>

      {/* Request form */}
      <section id="request" className="max-w-3xl mx-auto px-5 py-16 border-t border-border/50 scroll-mt-16">
        {done ? (
          <div className="text-center py-10">
            <div className="w-14 h-14 rounded-2xl bg-gradient-accent text-accent-foreground flex items-center justify-center mx-auto mb-4"><Check className="w-7 h-7" /></div>
            <h2 className="text-2xl font-display font-bold">Request received.</h2>
            <p className="mt-2 text-muted-foreground">We’ll reach out to <span className="text-foreground">{email}</span> with a sample and next steps.</p>
            <Link to="/" className="mt-6 inline-flex items-center gap-2 text-accent font-bold text-sm">Back to Routte</Link>
          </div>
        ) : (
          <>
            <div className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent">Request access</div>
            <h2 className="mt-3 text-2xl md:text-3xl font-display font-bold">Tell us what you’re planning.</h2>
            <p className="mt-2 text-sm text-muted-foreground">We’ll send a sample report and pricing for your markets.</p>

            <div className="mt-6 grid sm:grid-cols-2 gap-3">
              <Field label="Organization *"><input value={org} onChange={(e) => setOrg(e.target.value)} className="input" placeholder="Tourism Authority of…" /></Field>
              <Field label="Work email *"><input value={email} onChange={(e) => setEmail(e.target.value)} className="input" placeholder="you@org.com" type="email" /></Field>
              <Field label="Your name"><input value={contact} onChange={(e) => setContact(e.target.value)} className="input" placeholder="Full name" /></Field>
              <Field label="Interested in">
                <select value={plan} onChange={(e) => setPlan(e.target.value)} className="input">
                  <option value="snapshot">Snapshot report</option>
                  <option value="trends">Trends subscription</option>
                  <option value="api">Market API</option>
                </select>
              </Field>
            </div>
            <div className="mt-3">
              <Field label="What you’re trying to answer">
                <textarea value={useCase} onChange={(e) => setUseCase(e.target.value)} rows={3} className="input resize-none" placeholder="e.g. Which secondary cities are heating up for Q4 campaign spend?" />
              </Field>
            </div>

            <button onClick={submit} disabled={busy} className="mt-5 w-full h-12 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.99] transition-transform disabled:opacity-60">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />} Request a sample
            </button>

            <div className="mt-6 flex items-start gap-2.5 rounded-2xl border border-border surface-2 p-4">
              <ShieldCheck className="w-4 h-4 text-accent mt-0.5 shrink-0" />
              <p className="text-[12px] text-muted-foreground leading-relaxed">
                Aggregate and anonymized only. No individual traveller is ever identified — figures are k-thresholded (min 5) and PDPA-aligned. You buy market signal, not people. See <Link to="/data-terms" className="text-accent underline underline-offset-2">how we use data</Link>.
              </p>
            </div>
          </>
        )}
      </section>

      <footer className="border-t border-border/50 py-8 text-center">
        <p className="text-[11px] text-muted-foreground/70">© 2026 Routte · Local Experience Network · <Link to="/" className="hover:text-foreground">Home</Link> · <Link to="/privacy" className="hover:text-foreground">Privacy</Link></p>
      </footer>

      <style>{`.input{width:100%;border-radius:0.9rem;border:1px solid hsl(var(--border));background:hsl(var(--secondary)/0.4);padding:0.65rem 0.85rem;font-size:0.9rem;color:hsl(var(--foreground));outline:none}.input:focus{border-color:hsl(var(--accent))}`}</style>
    </div>
  );
};

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <label className="block">
    <span className="block text-[11px] font-mono-data uppercase tracking-[0.16em] text-muted-foreground mb-1.5">{label}</span>
    {children}
  </label>
);

export default DataProduct;
