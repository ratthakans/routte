import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="space-y-2">
    <h2 className="text-sm font-semibold text-foreground">{title}</h2>
    <div className="text-sm text-muted-foreground leading-relaxed space-y-2">{children}</div>
  </section>
);

const Privacy = () => {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-background text-foreground safe-area-top">
      <div className="mx-auto max-w-2xl px-5 py-8">
        <button
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/auth'))}
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground mb-6"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back
        </button>

        <h1 className="text-2xl font-display font-bold mb-1">Privacy Policy</h1>
        <p className="text-xs text-muted-foreground mb-8">Last updated: June 29, 2026</p>

        <div className="space-y-6">
          <Section title="Who we are">
            <p>
              ROUTTE ("we", "us") is a trip-planning app that builds story-driven day routes.
              This policy explains what we collect and how we use it. Questions:{' '}
              <a href="mailto:rakan.suwanphakdee@gmail.com" className="text-accent underline underline-offset-2">
                rakan.suwanphakdee@gmail.com
              </a>.
            </p>
          </Section>

          <Section title="What we collect">
            <ul className="list-disc pl-5 space-y-1">
              <li><span className="text-foreground">Account</span> — email address (and basic profile info if you sign in with Google).</li>
              <li><span className="text-foreground">Location</span> — your device location, only while you use the app and only if you grant permission. Used to find nearby places and guide you during a trip. We do not track location in the background.</li>
              <li><span className="text-foreground">Trip data</span> — routes you generate and save, places you pick or wishlist, ratings and feedback you submit, and messages you send to the AI concierge.</li>
              <li><span className="text-foreground">Usage analytics</span> — in-app events (e.g. "route generated") and performance metrics, tied to a random session ID, used to improve the product.</li>
            </ul>
          </Section>

          <Section title="How we use it">
            <p>
              To generate and personalize your routes, remember your saved places and preferences,
              power the AI concierge, and understand which features work. We do not sell your
              personal data, and we do not show third-party advertising.
            </p>
          </Section>

          <Section title="Aggregate insights">
            <p>
              We combine trip activity across all members into anonymized, aggregate market
              intelligence (e.g. which cities and categories are trending) that we may sell to
              tourism boards, businesses, and researchers. This never includes your identity, exact
              location, or messages — only counts and trends, and only above a minimum group size.
              You can exclude yourself anytime in <span className="text-foreground">Profile → Data &amp; privacy</span>.
              See <button onClick={() => navigate('/data-terms')} className="text-accent underline underline-offset-2">how we use data</button>.
            </p>
          </Section>

          <Section title="Service providers">
            <p>Your data is processed by the infrastructure we run on:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li><span className="text-foreground">Supabase</span> — database, authentication, and hosting of our backend.</li>
              <li><span className="text-foreground">Anthropic (Claude)</span> — generates route stories and concierge replies. Prompts include your trip request and recent concierge messages, not your email or identity.</li>
              <li><span className="text-foreground">Google Maps Platform</span> — place search, geocoding, photos, and travel times.</li>
            </ul>
          </Section>

          <Section title="Retention & deletion">
            <p>
              Your data is kept while your account is active. You can request deletion of your
              account and all associated data at any time by emailing us — we will complete it
              within 30 days.
            </p>
          </Section>

          <Section title="Your choices">
            <ul className="list-disc pl-5 space-y-1">
              <li>Location permission can be revoked anytime in your device settings; the app still works with a manually chosen city.</li>
              <li>Notifications are optional and can be disabled in device settings.</li>
              <li>You can request a copy or deletion of your data by email.</li>
            </ul>
          </Section>

          <Section title="Changes">
            <p>
              If this policy changes materially, we will update the date above and note it in the app.
            </p>
          </Section>
        </div>
      </div>
    </div>
  );
};

export default Privacy;
