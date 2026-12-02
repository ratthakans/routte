// /pass/:slug — static placeholder for the Route Pass sales page.
//
// This stands in for the real page (draft PR #22), which will replace this file
// once it is rebased onto the prerendered structure. It exists so the route
// template, the per-slug prerender and the sitemap logic are real and tested.
// It is noindex and has no Buy button until checkout exists.
import { useParams } from 'react-router-dom';
import PageMeta from '@/components/seo/PageMeta';
import { PASS_SLUGS } from './slugs';

const PassSalesPage = () => {
  const { slug = '' } = useParams<{ slug: string }>();
  const known = PASS_SLUGS.includes(slug);
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <PageMeta path={`/pass/${slug}`} title="Route Pass · Phuket Old Town | Routte" description="A day of four local stops in Phuket Old Town, coming in 2027." noindex />
      <header className="border-b border-border/50">
        <div className="max-w-xl mx-auto px-5 h-14 flex items-center"><a href="/" className="font-logo text-lg">ROUTTE</a></div>
      </header>
      <main className="max-w-xl mx-auto px-5 pt-12 pb-20">
        <p className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent">Route Pass · Phuket Old Town</p>
        <h1 className="mt-3 text-4xl font-display font-bold leading-tight text-balance">{known ? 'Slow Old Town — shophouses, kopi and print' : 'Route Pass'}</h1>
        <p className="mt-4 text-muted-foreground leading-relaxed">Four stops in one neighbourhood, one unhurried day. Coming to Phuket Old Town in 2027.</p>
      </main>
    </div>
  );
};

export default PassSalesPage;
