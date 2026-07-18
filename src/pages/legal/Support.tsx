import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Mail, CreditCard, MapPin, UserX } from 'lucide-react';

// Public support page — the App Store "Support URL" points here, so it must
// work signed-out on the open web (listed in WEB_OK) and load standalone.
const Row = ({ icon, title, body }: { icon: React.ReactNode; title: string; body: React.ReactNode }) => (
  <div className="flex items-start gap-3 rounded-2xl border border-border surface-2 p-4">
    <div className="w-9 h-9 rounded-xl bg-accent/12 text-accent flex items-center justify-center shrink-0">{icon}</div>
    <div className="min-w-0">
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <div className="text-[13px] text-muted-foreground leading-relaxed mt-0.5">{body}</div>
    </div>
  </div>
);

const Support = () => {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-background text-foreground safe-area-top">
      <div className="mx-auto max-w-2xl px-5 py-8">
        <button
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground mb-6"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back
        </button>

        <h1 className="text-2xl font-display font-bold mb-1">Support</h1>
        <p className="text-sm text-muted-foreground mb-8">
          We answer every message — usually within 24 hours.
        </p>

        <a
          href="mailto:rakan.suwanphakdee@gmail.com?subject=ROUTTE%20support"
          className="flex items-center justify-center gap-2 w-full h-12 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm mb-8"
        >
          <Mail className="w-4 h-4" /> Email support
        </a>

        <div className="space-y-3">
          <Row
            icon={<CreditCard className="w-4 h-4" />}
            title="Payments & refunds"
            body={<>For a mistaken scan-to-pay charge, the venue can refund it on the spot from their Routte Merchant app — or email us with the date, venue, and amount and we'll make it right. Refunds return to your card within a few business days.</>}
          />
          <Row
            icon={<MapPin className="w-4 h-4" />}
            title="Wrong place details"
            body={<>Spotted a closed venue or wrong hours in a route? Tell us which city and stop — verified, accurate places are the whole point, so these reports jump the queue.</>}
          />
          <Row
            icon={<UserX className="w-4 h-4" />}
            title="Account & data"
            body={<>Delete your account anytime in <span className="text-foreground">Profile → Delete account</span> (immediate and permanent), or email us to request a copy or deletion of your data.</>}
          />
        </div>

        <p className="text-xs text-muted-foreground mt-8">
          See also our{' '}
          <button onClick={() => navigate('/privacy')} className="text-accent underline underline-offset-2">Privacy Policy</button>{' '}
          and{' '}
          <button onClick={() => navigate('/terms')} className="text-accent underline underline-offset-2">Terms of Service</button>.
        </p>
      </div>
    </div>
  );
};

export default Support;
