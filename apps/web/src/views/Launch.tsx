'use client';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, CalendarX } from 'lucide-react';
import { setLanguage } from '@/i18n';
import { Link, useLocation } from 'react-router-dom';
import ThaiSafe from '@/compat/ThaiSafe';
import OperatorBlock from '@/web/OperatorBlock';
import PageMeta from '@/components/seo/PageMeta';

// routte.to/launch — the 19 Dec 2026 launch night at One Nimman was cancelled
// together with the 22 Dec Chiang Mai opening. This page stays up as a notice
// (people hold tickets and QR links to it); it no longer takes registrations.
// A ticket link (?t=<code>) still resolves, so a holder sees their own ticket
// marked cancelled.
const EVENT_LD = {
  '@context': 'https://schema.org',
  '@type': 'Event',
  name: 'Routte Launch Night · Chiang Mai',
  description: 'Cancelled. The Routte launch night planned for 19 December 2026 at One Nimman, Chiang Mai will not take place.',
  startDate: '2026-12-19',
  eventStatus: 'https://schema.org/EventCancelled',
  eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
  location: {
    '@type': 'Place', name: 'One Nimman',
    address: { '@type': 'PostalAddress', addressLocality: 'Chiang Mai', addressCountry: 'TH' },
  },
  organizer: { '@type': 'Organization', name: 'Routte', url: 'https://routte.to/' },
  url: 'https://routte.to/launch',
};

type Ticket = { no: number; name: string };

const Launch = () => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'th' ? 'th' : 'en';
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const { pathname } = useLocation();

  // routte.to/launch?t=<code> — look the ticket up so its holder sees it was cancelled.
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get('t');
    if (!code) return;
    window.history.replaceState(null, '', pathname);
    // The Supabase client loads only for a ticket link, not for every visit. Call the method on the
    // client itself (a detached `supabase.rpc` loses `this` and throws).
    import('@/integrations/supabase/client').then(({ supabase }) => supabase.rpc('launch_ticket', { p_code: code })).then(({ data }) => {
      const row = data as { ticket_no: number; name: string } | null;
      if (row) setTicket({ no: row.ticket_no, name: row.name });
    }).catch(() => {});
  }, [pathname]);

  return (
    <div className="min-h-dvh bg-background text-foreground overflow-x-hidden">
      <PageMeta noindex path="/launch" title={t('launch.metaTitle')} description={t('launch.metaDesc')}>
        <script type="application/ld+json">{JSON.stringify(EVENT_LD)}</script>
      </PageMeta>

      <header className="sticky top-0 z-40 backdrop-blur-xl bg-background/70 border-b border-border/50 safe-area-top">
        <div className="max-w-3xl mx-auto flex items-center justify-between px-5 h-14">
          <Link to="/" className="font-logo text-lg">ROUTTE</Link>
          <div className="flex items-center gap-0.5 p-0.5 rounded-full border border-border surface-2">
            {(['th', 'en'] as const).map((lng) => (
              <button key={lng} onClick={() => setLanguage(lng)}
                className={`px-2.5 h-7 rounded-full text-[11px] font-bold transition-colors ${lang === lng ? 'bg-gradient-accent text-accent-foreground' : 'text-muted-foreground'}`}>
                {t(`landing.lang.${lng}`)}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-5 pt-12 md:pt-20 pb-20">
        <div className="inline-flex items-center gap-2 h-8 px-3 rounded-full border border-border surface-2 text-[11px] font-mono-data uppercase tracking-[0.2em] text-muted-foreground">
          <CalendarX className="w-3.5 h-3.5 text-accent" /> {t('launch.eyebrow')}
        </div>
        <h1 className={`mt-5 text-[36px] md:text-6xl font-display font-bold tracking-tight text-balance ${lang === 'th' ? 'leading-[1.25]' : 'leading-[1.05]'}`}>{t('launch.title')}</h1>
        <p className="mt-5 text-base md:text-lg text-muted-foreground leading-relaxed">{t('launch.body')}</p>

        {ticket && (
          <div className="mt-8 rounded-3xl border border-border bg-card p-5" role="status">
            <p className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-muted-foreground">{t('launch.ticketLabel', { n: String(ticket.no).padStart(3, '0') })}</p>
            <p className="mt-1 font-display font-bold text-xl">{ticket.name}</p>
            <p className="mt-2 text-sm text-foreground/90">{t('launch.ticketCancelled')}</p>
          </div>
        )}

        <div className="mt-8 rounded-2xl border border-border surface-2 p-5">
          <p className="font-display font-bold">{t('launch.ifRegistered')}</p>
          <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">{t('launch.ifRegisteredBody')}</p>
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link to="/" className="inline-flex items-center gap-2 h-12 px-6 rounded-full bg-gradient-accent text-accent-foreground font-bold text-sm">
            {t('launch.backHome')} <ArrowRight className="w-4 h-4" />
          </Link>
          <Link to="/support" className="text-[13px] text-muted-foreground hover:text-foreground">{t('launch.contact')}</Link>
        </div>
      </main>

      <footer className="border-t border-border/50">
        <div className="max-w-3xl mx-auto px-5 pt-6"><OperatorBlock /></div>
        <div className="max-w-3xl mx-auto px-5 py-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-[12px] text-muted-foreground">
          <Link to="/" className="font-logo text-sm text-foreground">ROUTTE</Link>
          <span><ThaiSafe text={t('site.descriptor')} /></span>
          <Link to="/privacy" className="hover:text-foreground">{t('landing.footer.privacy')}</Link>
        </div>
      </footer>
    </div>
  );
};

export default Launch;
