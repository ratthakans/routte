'use client';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { SUPPORT_EMAIL } from '@/web/operator';
import PageMeta from '@/components/seo/PageMeta';

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="space-y-2">
    <h2 className="text-sm font-semibold text-foreground">{title}</h2>
    <div className="text-sm text-muted-foreground leading-relaxed space-y-2">{children}</div>
  </section>
);

const DataTerms = () => {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-background text-foreground safe-area-top">
      <PageMeta
        path="/data-terms"
        title="How Routte uses data | Routte"
        description="How Routte turns trips into anonymised, aggregate market intelligence — what goes in, how identity is protected, and how to opt out."
      />
      <div className="mx-auto max-w-2xl px-5 py-8">
        <button
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground mb-6"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back
        </button>

        <h1 className="text-2xl font-display font-bold mb-1">How Routte uses data</h1>
        <p className="text-xs text-muted-foreground mb-8">For members and data partners · Last updated: July 6, 2026</p>

        <div className="space-y-6">
          <Section title="The short version">
            <p>
              Routte turns how people move through cities into <span className="text-foreground">aggregate market intelligence</span> — city demand,
              category trends, and spend signal — which we may sell to tourism boards, hospitality chains, and researchers.
              We never sell your personal data, and no individual is ever identifiable in what we share.
            </p>
          </Section>

          <Section title="What goes into the aggregate">
            <p>Anonymized, combined signals only: which cities and categories are active, when people travel, and confirmed perk redemptions as a proxy for commercial activity. Names, emails, exact locations, and message content are <span className="text-foreground">never</span> included.</p>
          </Section>

          <Section title="How we protect identity">
            <ul className="list-disc pl-5 space-y-1">
              <li><span className="text-foreground">k-anonymity</span> — a city or segment only appears once enough distinct travellers are in it (a minimum threshold, at least 5 for anything we sell).</li>
              <li><span className="text-foreground">No row-level access</span> — partners receive counts and trends, never underlying records. API keys are hashed and rate-limited.</li>
              <li><span className="text-foreground">Aggregation, not tracking</span> — we don't build advertising profiles or share device identifiers.</li>
            </ul>
          </Section>

          <Section title="Your control (opt-out)">
            <p>
              You can remove yourself from the sold aggregate anytime: <span className="text-foreground">Profile → Data &amp; privacy → Share anonymized trip insights</span>.
              Turning it off excludes your activity from all future market-intelligence exports. Your own trips, passport, and perks keep working exactly the same.
            </p>
          </Section>

          <Section title="For data partners">
            <p>
              Access is granted per-organization under a written agreement. You may not attempt to re-identify individuals, resell the raw feed, or combine it with other datasets to single out a person.
              Reports are anonymized and intended for market planning. Contact{' '}
              <a href={`mailto:${SUPPORT_EMAIL}`} className="text-accent underline underline-offset-2">{SUPPORT_EMAIL}</a>.
            </p>
          </Section>

          <Section title="Alignment">
            <p>We aim to align with Thailand's PDPA and comparable regimes. This page describes our practices; it is not a substitute for the full <button onClick={() => navigate('/privacy')} className="text-accent underline underline-offset-2">Privacy Policy</button>.</p>
          </Section>
        </div>
      </div>
    </div>
  );
};

export default DataTerms;
