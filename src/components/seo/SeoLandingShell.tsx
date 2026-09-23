import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Sparkles, MapPin, BookOpen } from 'lucide-react';
import type { ReactNode } from 'react';

interface FaqItem { q: string; a: string }
interface StoryExample { title: string; intro: string; stops: string[] }

interface Props {
  path: string;          // e.g. "/personalized-travel-itinerary"
  title: string;         // <title> + h1 default
  description: string;   // meta description + hero subline
  h1?: string;
  intro: ReactNode;
  stories: StoryExample[];
  faqs: FaqItem[];
}

const BASE = 'https://routte.to';

const SeoLandingShell = ({ path, title, description, h1, intro, stories, faqs }: Props) => {
  const url = `${BASE}${path}`;
  const faqLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        <link rel="canonical" href={url} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:url" content={url} />
        <meta property="og:type" content="website" />
        <meta name="twitter:card" content="summary_large_image" />
        <script type="application/ld+json">{JSON.stringify(faqLd)}</script>
      </Helmet>

      {/* Top bar */}
      <header className="sticky top-0 z-20 backdrop-blur-md bg-background/80 border-b border-border">
        <div className="max-w-5xl mx-auto px-5 h-14 flex items-center justify-between">
          <Link to="/" className="font-logo text-lg">ROUTTE</Link>
          <Link
            to="/auth"
            className="px-4 py-2 rounded-full bg-gradient-accent text-accent-foreground text-xs font-bold flex items-center gap-1.5"
          >
            Start free <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </header>

      {/* Hero */}
      <section className="max-w-5xl mx-auto px-5 pt-16 pb-12">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-coral-light text-accent text-[11px] font-bold tracking-wide uppercase">
            <Sparkles className="w-3 h-3" /> Don't search the city. Experience it.
          </span>
          <h1 className="mt-4 text-4xl md:text-6xl font-black leading-[1.05] tracking-tight">{h1 || title}</h1>
          <p className="mt-5 text-base md:text-lg text-muted-foreground max-w-2xl">{description}</p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              to="/auth"
              className="px-6 py-3.5 rounded-full bg-gradient-accent text-accent-foreground font-bold flex items-center gap-2"
            >
              Plan my trip free <ArrowRight className="w-4 h-4" />
            </Link>
            <Link to="/demo" className="px-6 py-3.5 rounded-full surface-2 border border-border font-bold">
              See a sample route
            </Link>
          </div>
        </motion.div>
      </section>

      {/* 3-pillar */}
      <section className="max-w-5xl mx-auto px-5 pb-16 grid md:grid-cols-3 gap-4">
        {[
          { icon: Sparkles, title: 'Lifestyle-aware', body: 'AI matches pace, vibe, and time-of-day to how you like to travel.' },
          { icon: BookOpen, title: 'Stories, not lists', body: 'Every trip is a chapter — with a title, intro, and bridges between stops.' },
          { icon: MapPin, title: 'Local depth', body: 'Hidden gems alongside the icons, verified by locals.' },
        ].map((p) => (
          <div key={p.title} className="p-5 rounded-3xl surface-2 border border-border">
            <div className="w-10 h-10 rounded-2xl bg-gradient-accent text-accent-foreground flex items-center justify-center mb-3">
              <p.icon className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-base">{p.title}</h3>
            <p className="text-sm text-muted-foreground mt-1">{p.body}</p>
          </div>
        ))}
      </section>

      {/* Intro long-form */}
      <section className="max-w-3xl mx-auto px-5 pb-16">
        <div className="prose prose-invert text-foreground/90 text-base leading-relaxed space-y-4">
          {intro}
        </div>
      </section>

      {/* Story examples */}
      <section className="max-w-5xl mx-auto px-5 pb-20">
        <h2 className="text-2xl md:text-3xl font-black mb-6">Sample stories</h2>
        <div className="grid md:grid-cols-3 gap-4">
          {stories.map((s) => (
            <article key={s.title} className="p-5 rounded-3xl surface-2 border border-border">
              <h3 className="font-bold text-lg leading-snug">{s.title}</h3>
              <p className="text-sm text-muted-foreground mt-2">{s.intro}</p>
              <ul className="mt-4 space-y-1.5">
                {s.stops.map((st, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm">
                    <span className="mt-1 w-1.5 h-1.5 rounded-full bg-accent shrink-0" />
                    <span>{st}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section className="max-w-3xl mx-auto px-5 pb-24">
        <h2 className="text-2xl md:text-3xl font-black mb-6">FAQ</h2>
        <div className="space-y-3">
          {faqs.map((f) => (
            <details key={f.q} className="p-4 rounded-2xl surface-2 border border-border group">
              <summary className="font-bold cursor-pointer list-none flex items-center justify-between">
                {f.q}
                <span className="text-accent transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-sm text-muted-foreground">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Final CTA */}
      <section className="max-w-3xl mx-auto px-5 pb-24 text-center">
        <h2 className="text-3xl md:text-4xl font-black">Your story, designed in seconds.</h2>
        <p className="mt-3 text-muted-foreground">Free to use. No credit card. Pick a city and let Routte write your day.</p>
        <Link
          to="/auth"
          className="mt-7 inline-flex items-center gap-2 px-7 py-4 rounded-full bg-gradient-accent text-accent-foreground font-bold"
        >
          Start free <ArrowRight className="w-4 h-4" />
        </Link>
      </section>

      <footer className="border-t border-border py-10 text-center text-xs text-muted-foreground">
        <p>© {new Date().getFullYear()} ROUTTE · Trips with a story, designed around your lifestyle</p>
      </footer>
    </div>
  );
};

export default SeoLandingShell;
