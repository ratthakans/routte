import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="space-y-2">
    <h2 className="text-sm font-semibold text-foreground">{title}</h2>
    <div className="text-sm text-muted-foreground leading-relaxed space-y-2">{children}</div>
  </section>
);

const Terms = () => {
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

        <h1 className="text-2xl font-display font-bold mb-1">Terms of Service</h1>
        <p className="text-xs text-muted-foreground mb-8">Last updated: July 18, 2026</p>

        <div className="space-y-6">
          <Section title="The service">
            <p>
              ROUTTE generates AI-planned day routes and travel suggestions. By creating an
              account or using the app you agree to these terms. If you do not agree, please
              don't use the service.
            </p>
          </Section>

          <Section title="Travel information is advisory">
            <p>
              Routes, opening hours, travel times, and place details are generated from
              third-party data and AI and may be inaccurate, outdated, or incomplete. Always
              use your own judgment — check opening hours, local conditions, and safety before
              and during a trip. You travel at your own risk; ROUTTE is not responsible for
              your experiences at, or the conduct of, any venue or third party.
            </p>
          </Section>

          <Section title="Your account">
            <ul className="list-disc pl-5 space-y-1">
              <li>You must provide accurate information and keep your credentials secure.</li>
              <li>You are responsible for activity under your account.</li>
              <li>You may delete your account at any time in Profile → Delete account (or by contacting us).</li>
            </ul>
          </Section>

          <Section title="Acceptable use">
            <p>
              Don't abuse the service: no scraping, automated bulk requests, attempts to
              circumvent rate limits, reverse engineering, or use of the AI features to
              generate unlawful or harmful content. Reviews and feedback you submit must be
              honest and must not infringe anyone's rights. We may suspend accounts that
              violate these rules.
            </p>
          </Section>

          <Section title="Content">
            <p>
              You keep ownership of content you submit (reviews, photos, feedback) and grant
              us a license to host and display it within the service. Place data and photos
              are provided by Google Maps Platform and belong to their respective owners.
              AI-generated route stories are provided for your personal use.
            </p>
          </Section>

          <Section title="Payments & refunds">
            <ul className="list-disc pl-5 space-y-1">
              <li>ROUTTE Pro is an auto-renewable subscription, offered monthly or yearly. It renews automatically until cancelled.</li>
              <li>Bought in the iOS app, ROUTTE Pro is sold through Apple In-App Purchase: payment is charged to your Apple ID at confirmation, renewal is charged within 24 hours before the current period ends, and you manage or cancel it in your Apple ID account settings. Bought on the web, it is billed in Thai Baht via Stripe and managed on the web. Refunds for App Store purchases are handled by Apple.</li>
              <li>Scan-to-pay lets a partner venue bill your saved card only after you approve the exact amount on your device. The venue is the seller of the goods or services; ROUTTE processes the payment on the venue's behalf.</li>
              <li>Mistaken or disputed scan-to-pay charges can be refunded by the venue in full — contact the venue or us. Refunds return to the original card within a few business days.</li>
              <li>Except where required by law, subscription fees for periods already started are non-refundable; cancelling stops the next renewal.</li>
            </ul>
          </Section>

          <Section title="Disclaimer & liability">
            <p>
              The service is provided "as is" without warranties of any kind. To the maximum
              extent permitted by law, our total liability for any claim related to the
              service is limited to the amount you paid us in the 12 months before the claim
              (currently zero for free accounts).
            </p>
          </Section>

          <Section title="Changes & contact">
            <p>
              We may update these terms; material changes will be noted in the app. Continued
              use after changes means acceptance. Contact:{' '}
              <a href="mailto:rakan.suwanphakdee@gmail.com" className="text-accent underline underline-offset-2">
                rakan.suwanphakdee@gmail.com
              </a>.
            </p>
          </Section>
        </div>
      </div>
    </div>
  );
};

export default Terms;
