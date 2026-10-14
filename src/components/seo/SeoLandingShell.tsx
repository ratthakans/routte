import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Sparkles, Clock, BookOpen, Scale } from 'lucide-react';
import type { ReactNode } from 'react';
import PageMeta from './PageMeta';
import { PLANS_LINE } from './copy';

interface FaqItem { q: string; a: string }
interface StoryExample { title: string; intro: string; stops: string[] }

interface Props {
  path: string;          // e.g. "/personalized-travel-itinerary"
  title: string;         // <title> + h1 default
  description: string;   // meta description + hero subline
  h1?: string;
  intro: ReactNode;
  /** Example days. Omit for a city Routte doesn't make days in yet. */
  stories?: StoryExample[];
  storiesNote?: string;
  faqs: FaqItem[];
}

// Where every CTA goes. The App Store build still describes the old app, so
// until Landing's APP_STORE_READY flips, the way in is the Routte 100.
const JOIN = { pathname: '/', hash: '#routte-100' };

const SeoLandingShell = ({ path, title, description, h1, intro, stories = [], storiesNote, faqs }: Props) => {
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
      <PageMeta path={path} title={title} description={description}>
        <script type="application/ld+json">{JSON.stringify(faqLd)}</script>
      </PageMeta>

      {/* Top bar */}
      <header className="sticky top-0 z-20 backdrop-blur-md bg-background/80 border-b border-border">
        <div className="max-w-5xl mx-auto px-5 h-14 flex items-center justify-between">
          <Link to="/" className="font-logo text-lg">ROUTTE</Link>
          <Link
            to={JOIN}
            className="px-4 py-2 rounded-full bg-gradient-accent text-accent-foreground text-xs font-bold flex items-center gap-1.5"
          >
            Join the Routte 100 <ArrowRight className="w-3.5 h-3.5" />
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
              to={JOIN}
              className="px-6 py-3.5 rounded-full bg-gradient-accent text-accent-foreground font-bold flex items-center gap-2"
            >
              Join the Routte 100 <ArrowRight className="w-4 h-4" />
            </Link>
            <Link to="/demo" className="px-6 py-3.5 rounded-full surface-2 border border-border font-bold">
              See a sample Routte
            </Link>
          </div>
        </motion.div>
      </section>

      {/* 3-pillar */}
      <section className="max-w-5xl mx-auto px-5 pb-16 grid md:grid-cols-3 gap-4">
        {[
          { icon: BookOpen, title: 'Told by locals', body: 'Every word about a place comes from the people behind it. No story from a local, no description.' },
          { icon: Clock, title: 'Fits the time you have', body: 'Tell Routte how long you have and how you feel. It makes a route you can actually go and do.' },
          { icon: Scale, title: 'Nobody buys position', body: 'No ads, no sponsored spots. Places are chosen by hand, and busy ones step back so quieter ones get a turn.' },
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

      {/* Example days */}
      {stories.length > 0 && (
      <section className="max-w-5xl mx-auto px-5 pb-20">
        <h2 className="text-2xl md:text-3xl font-black mb-2">What a day can look like</h2>
        <p className="text-sm text-muted-foreground mb-6">{storiesNote ?? 'Illustrations of the shape of a day — a real Routte is made from the places and stories Routte has in that city.'}</p>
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
      )}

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
        <h2 className="text-3xl md:text-4xl font-black">Don't search the city. Experience it.</h2>
        <p className="mt-3 text-muted-foreground">Starting in Chiang Mai, opening 10 November. {PLANS_LINE}</p>
        <Link
          to={JOIN}
          className="mt-7 inline-flex items-center gap-2 px-7 py-4 rounded-full bg-gradient-accent text-accent-foreground font-bold"
        >
          Join the Routte 100 <ArrowRight className="w-4 h-4" />
        </Link>
      </section>

      <footer className="border-t border-border py-10 text-center text-xs text-muted-foreground">
        <p>© {new Date().getFullYear()} Routte · Local stories, made into a route you can go and do</p>
        <p className="mt-2 space-x-4">
          <Link to="/how-routte-chooses" className="hover:text-foreground">How Routte chooses</Link>
          <Link to="/privacy" className="hover:text-foreground">Privacy</Link>
          <Link to="/terms" className="hover:text-foreground">Terms</Link>
          <Link to="/support" className="hover:text-foreground">Support</Link>
        </p>
      </footer>
    </div>
  );
};

export default SeoLandingShell;
