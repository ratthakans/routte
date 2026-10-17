import { useEffect, useRef, useState } from 'react';
import PageMeta from '@/components/seo/PageMeta';
import { useTranslation } from 'react-i18next';
import * as htmlToImage from 'html-to-image';
import { toast } from 'sonner';
import { ArrowDown, ArrowRight, CalendarDays, CalendarPlus, Clock, Download, Link2, Loader2, MapPin, RefreshCw, Share2, Shirt, ListOrdered, Car } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { setLanguage, setDefaultLanguage } from '@/i18n';
import { supabase } from '@/integrations/supabase/client';
import { getStoredRef, captureRef } from '@/lib/referral';
import { track } from '@/lib/analytics';
import { shareContent } from '@/lib/share';
import { shareImage } from '@/lib/shareImage';
import { esc, foldLine } from '@/lib/icsExport';

// Launch night invitation — routte.to/launch.
//
// What is fixed goes on the card: the date and the venue. Everything else
// (time, programme, dress, getting there) is marked "coming soon" rather than
// guessed, and registered guests get it by email. Registering is a request for
// a seat: seats are limited, and the team confirms each one from the admin.
const EVENT = 'cm-2026';
const EVENT_DATE = new Date('2026-12-19T00:00:00+07:00');
const STORE_KEY = 'routte_launch_ticket_cm2026';
// Date only: the time is published later from Admin → Launch night.
const EVENT_LD = {
  '@context': 'https://schema.org',
  '@type': 'Event',
  name: 'Routte Launch Night · Chiang Mai',
  description: 'The night Routte, the Local Experience Network, opens its first city. Routte opens to everyone in Chiang Mai on 22 December 2026.',
  startDate: '2026-12-19',
  eventStatus: 'https://schema.org/EventScheduled',
  eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
  location: {
    '@type': 'Place', name: 'One Nimman',
    address: { '@type': 'PostalAddress', addressLocality: 'Chiang Mai', addressCountry: 'TH' },
  },
  organizer: { '@type': 'Organization', name: 'Routte', url: 'https://routte.to/' },
  url: 'https://routte.to/launch',
};
const ROLES = ['local', 'guest', 'venue', 'creator', 'press', 'partner'] as const;
type Role = (typeof ROLES)[number];
// `code` is the private check-in code (launch_registrations.checkin_code).
// Tickets saved before it existed have none and simply show no QR.
type Ticket = { no: number; name: string; code?: string };
type TicketStatus = 'requested' | 'confirmed' | 'waitlist' | 'declined' | 'checked_in';
// What the team has decided and published in Admin → Launch night.
export type LaunchDetails = {
  capacity: number | null; doors_at: string | null; starts_at: string | null;
  programme: string[]; dress: string | null; travel: string | null; published: boolean;
};

const ticketUrl = (code: string) => `https://routte.to/launch?t=${code}`;
const hhmm = (iso: string | null, locale: string) =>
  iso ? new Date(iso).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Bangkok' }) : null;

/** An .ics for the night — with the real time once it is published, all-day before that. */
const downloadIcs = (d: LaunchDetails | null, name: string) => {
  const stamp = (x: Date) => x.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const start = d?.published && (d.doors_at || d.starts_at) ? new Date((d.doors_at || d.starts_at)!) : null;
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Routte//Launch//EN', 'BEGIN:VEVENT',
    `UID:routte-launch-cm-2026-${Date.now()}@routte.to`, `DTSTAMP:${stamp(new Date())}`,
    ...(start
      ? [`DTSTART:${stamp(start)}`, `DTEND:${stamp(new Date(start.getTime() + 3 * 3600_000))}`]
      : ['DTSTART;VALUE=DATE:20261219', 'DTEND;VALUE=DATE:20261220']),
    // TEXT values escaped and every line folded at 75 octets — the guest's
    // name is free text (a comma or a Thai name broke the file in some apps).
    `SUMMARY:${esc('Routte · launch night')}`, `LOCATION:${esc('One Nimman, Chiang Mai')}`,
    `DESCRIPTION:${esc(`${name ? `${name} · ` : ''}https://routte.to/launch`)}`, 'END:VEVENT', 'END:VCALENDAR',
  ].map(foldLine);
  const blob = new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  // Safari ignores a click on a detached anchor, and revoking the URL in the
  // same tick can cancel the download before it starts.
  const a = document.createElement('a');
  a.href = url;
  a.download = 'routte-launch.ics';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const pad = (n: number) => String(n).padStart(4, '0');

const daysLeft = () => {
  const now = new Date();
  return Math.max(0, Math.ceil((EVENT_DATE.getTime() - now.getTime()) / 86_400_000));
};

const readTicket = (): Ticket | null => {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw);
    return typeof v?.no === 'number' && typeof v?.name === 'string' ? v : null;
  } catch { return null; }
};
const saveTicket = (t: Ticket | null) => {
  try {
    if (t) localStorage.setItem(STORE_KEY, JSON.stringify(t));
    else localStorage.removeItem(STORE_KEY);
  } catch { /* private mode — the ticket still shows for this visit */ }
};

const Launch = () => {
  const { t, i18n } = useTranslation();
  useEffect(() => { setDefaultLanguage('th'); captureRef(window.location.search); track('launch_page_viewed'); }, []);
  const lang = i18n.language === 'th' ? 'th' : 'en';
  const locale = lang === 'th' ? 'th-TH' : 'en-GB';

  const weekday = EVENT_DATE.toLocaleDateString(locale, { weekday: 'long', timeZone: 'Asia/Bangkok' });
  const longDate = EVENT_DATE.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Bangkok' });
  const left = daysLeft();

  const [ticket, setTicket] = useState<Ticket | null>(() => readTicket());
  const formRef = useRef<HTMLElement>(null);

  // Time, programme, dress, travel — once the team publishes them.
  const [details, setDetails] = useState<LaunchDetails | null>(null);
  useEffect(() => {
    (supabase.from as any)('launch_events').select('capacity,doors_at,starts_at,programme,dress,travel,published')
      .eq('event', EVENT).maybeSingle().then(({ data }: { data: LaunchDetails | null }) => { if (data) setDetails(data); }, () => {});
  }, []);
  const live = details?.published ? details : null;
  const doors = hhmm(live?.doors_at ?? null, locale);
  const starts = hhmm(live?.starts_at ?? null, locale);
  const timeLine = doors ? t('launch.doorsAt', { time: doors }) : starts ? t('launch.startsAt', { time: starts }) : t('launch.timeSoon');

  // routte.to/launch?t=<code> opens that ticket on any device (the QR itself,
  // a copied ticket link, later the email). The code then lives on this device.
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get('t');
    if (!code) return;
    window.history.replaceState(null, '', '/launch');
    (supabase.rpc as any)('launch_ticket', { p_code: code }).then(({ data }: { data: { ticket_no: number; name: string } | null }) => {
      if (!data) { toast.error(t('launch.ticket.notFound')); return; }
      const tk = { no: data.ticket_no, name: data.name, code: code.toLowerCase() };
      saveTicket(tk); setTicket(tk);
      setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
    }, () => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-dvh bg-background text-foreground overflow-x-hidden">
      <PageMeta path="/launch" title={t('launch.metaTitle')} description={t('launch.metaDesc')}>
        <script type="application/ld+json">{JSON.stringify(EVENT_LD)}</script>
      </PageMeta>

      <header className="sticky top-0 z-40 backdrop-blur-xl bg-background/70 border-b border-border/50 safe-area-top">
        <div className="max-w-5xl mx-auto flex items-center justify-between px-5 h-14">
          <a href="/" className="font-logo text-lg">ROUTTE</a>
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

      {/* ── The invitation ─────────────────────────────────────────────── */}
      <section className="max-w-5xl mx-auto px-5 pt-10 md:pt-16">
        <div className="relative rounded-[28px] border border-accent/30 overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-accent/15 via-background to-background" />
          <div className="absolute inset-0 noise opacity-50" />

          {/* The radar — the same mark the app scans a street with. */}
          <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 md:-right-10 md:-top-10 w-[360px] h-[360px] md:w-[440px] md:h-[440px] opacity-40 md:opacity-70">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="absolute rounded-full border border-accent/20" style={{ inset: `${i * 14}%` }} />
            ))}
            <span className="absolute inset-0 rounded-full radar-sweep" />
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-accent shadow-[0_0_20px_hsl(var(--accent))]" />
          </div>

          <div className="relative p-6 md:p-12">
            <p className="text-[11px] font-mono-data uppercase tracking-[0.28em] text-accent">{t('launch.eyebrow')}</p>
            {/* Thai stacks tone marks above the line, so it needs the extra leading. */}
            <h1 className={`mt-5 text-[40px] md:text-7xl font-display font-bold tracking-tight max-w-2xl ${lang === 'th' ? 'leading-[1.25]' : 'leading-[1.02]'}`}>
              <span className="block">{t('launch.title1')}</span>
              <span className="block text-balance">{t('launch.title2')}</span>
            </h1>
            <p className="mt-5 text-base md:text-lg text-muted-foreground max-w-xl leading-relaxed">{t('launch.body')}</p>

            <div className="mt-8 grid sm:grid-cols-3 gap-px rounded-2xl overflow-hidden border border-border bg-border max-w-2xl">
              <div className="bg-background/80 p-4">
                <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-muted-foreground flex items-center gap-1.5"><CalendarDays className="w-3 h-3 text-accent" /> {t('launch.when')}</p>
                <p className="mt-1.5 font-display font-bold text-2xl tabular-nums">19 · 12</p>
                <p className="text-[12px] text-muted-foreground">{weekday} · {longDate}</p>
              </div>
              <div className="bg-background/80 p-4">
                <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-muted-foreground flex items-center gap-1.5"><MapPin className="w-3 h-3 text-accent" /> {t('launch.where')}</p>
                <p className="mt-1.5 font-display font-bold text-2xl">One Nimman</p>
                <p className="text-[12px] text-muted-foreground">{t('launch.city')}</p>
              </div>
              <div className="bg-background/80 p-4">
                <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-muted-foreground flex items-center gap-1.5"><Clock className="w-3 h-3 text-accent" /> {t('launch.countdown')}</p>
                <p className="mt-1.5 font-display font-bold text-2xl tabular-nums">{left > 0 ? t('launch.daysLeft', { n: left }) : t('launch.tonight')}</p>
                <p className="text-[12px] text-muted-foreground">{timeLine}</p>
              </div>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                onClick={() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                className="inline-flex items-center gap-2 h-12 px-6 rounded-full bg-gradient-accent text-accent-foreground font-bold text-sm shadow-lg shadow-accent/25"
              >
                {ticket ? t('launch.seeTicket') : t('launch.cta')} <ArrowDown className="w-4 h-4" />
              </button>
              <span className="text-[12px] text-muted-foreground">{t('launch.limited')}</span>
            </div>
          </div>
        </div>
      </section>

      {/* ── Register / ticket ──────────────────────────────────────────── */}
      <section ref={formRef} className="max-w-5xl mx-auto px-5 pt-16 md:pt-24 scroll-mt-16">
        <div className="grid md:grid-cols-[1fr_1.1fr] gap-8 md:gap-12 items-start">
          <div>
            <p className="text-[11px] font-mono-data uppercase tracking-[0.24em] text-accent">{t('launch.regEyebrow')}</p>
            <h2 className="mt-3 text-2xl md:text-4xl font-display font-bold text-balance">{t('launch.regTitle')}</h2>
            <p className="mt-3 text-sm md:text-base text-muted-foreground leading-relaxed">{t('launch.regBody')}</p>
            <ol className="mt-6 space-y-3">
              {(['s1', 's2', 's3'] as const).map((s, i) => (
                <li key={s} className="flex gap-3 text-[13px] text-muted-foreground leading-relaxed">
                  <span className="w-6 h-6 shrink-0 rounded-full border border-accent/40 text-accent text-[11px] font-mono-data flex items-center justify-center">{i + 1}</span>
                  <span>{t(`launch.steps.${s}`)}</span>
                </li>
              ))}
            </ol>
          </div>

          {ticket
            ? <TicketCard ticket={ticket} weekday={weekday} longDate={longDate} timeLine={timeLine} details={live} onReset={() => { saveTicket(null); setTicket(null); }} />
            : <RegisterForm lang={lang} onDone={(tk) => { saveTicket(tk); setTicket(tk); }} />}
        </div>
      </section>

      {/* ── Details: coming soon ───────────────────────────────────────── */}
      <section className="max-w-5xl mx-auto px-5 pt-16 md:pt-24">
        <div className="flex items-end justify-between gap-4 flex-wrap">
          <div>
            <p className="text-[11px] font-mono-data uppercase tracking-[0.24em] text-accent">{t('launch.detailsEyebrow')}</p>
            <h2 className="mt-3 text-2xl md:text-4xl font-display font-bold">{t('launch.detailsTitle')}</h2>
          </div>
          <span className="inline-flex items-center gap-2 h-8 px-3 rounded-full border border-accent/40 bg-accent/10 text-accent text-[11px] font-mono-data uppercase tracking-[0.2em]">
            <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" /> {live ? t('launch.published') : t('launch.comingSoon')}
          </span>
        </div>
        <div className="mt-6 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {([
            ['time', Clock], ['programme', ListOrdered], ['dress', Shirt], ['travel', Car],
          ] as const).map(([k, Icon]) => (
            <div key={k} className="rounded-2xl border border-border surface-2 p-5">
              <Icon className="w-4 h-4 text-accent" />
              <p className="mt-3 font-display font-bold">{t(`launch.details.${k}`)}</p>
              {(() => {
                // A published field shows as written; anything still undecided
                // keeps the "coming soon" placeholder rather than a guess.
                const value = !live ? null
                  : k === 'time' ? ([doors && t('launch.doorsAt', { time: doors }), starts && t('launch.startsAt', { time: starts })].filter(Boolean).join(' · ') || null)
                  : k === 'programme' ? (live.programme.length ? live.programme : null)
                  : k === 'dress' ? live.dress : live.travel;
                if (!value) return (
                  <>
                    <div className="mt-3 space-y-1.5" aria-label={t('launch.comingSoon')}>
                      <span className="block h-2 w-4/5 rounded-full bg-muted animate-pulse" />
                      <span className="block h-2 w-3/5 rounded-full bg-muted animate-pulse" />
                    </div>
                    <p className="mt-3 text-[12px] font-semibold text-muted-foreground">{t('launch.comingSoon')}</p>
                  </>
                );
                return Array.isArray(value)
                  ? <ol className="mt-2 space-y-1 text-[13px] text-foreground/90 leading-relaxed">{value.map((v, i) => <li key={i}>{v}</li>)}</ol>
                  : <p className="mt-2 text-[13px] text-foreground/90 leading-relaxed whitespace-pre-line">{value}</p>;
              })()}
            </div>
          ))}
        </div>
        <p className="mt-4 text-[13px] text-muted-foreground">{t('launch.detailsNote')}</p>
      </section>

      {/* ── After the night ────────────────────────────────────────────── */}
      <section className="max-w-5xl mx-auto px-5 py-16 md:py-24">
        <div className="rounded-3xl border border-border surface-2 p-6 md:p-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div>
            <p className="font-display font-bold text-xl md:text-2xl">{t('launch.afterTitle')}</p>
            <p className="mt-1.5 text-sm text-muted-foreground max-w-lg">{t('launch.afterBody')}</p>
          </div>
          <a href="/#routte-100" className="inline-flex items-center gap-2 h-11 px-5 rounded-full border border-border text-sm font-semibold hover:border-accent/40 transition-colors shrink-0">
            {t('launch.afterCta')} <ArrowRight className="w-4 h-4" />
          </a>
        </div>
      </section>

      <footer className="border-t border-border/50">
        <div className="max-w-5xl mx-auto px-5 py-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-[12px] text-muted-foreground">
          <a href="/" className="font-logo text-sm text-foreground">ROUTTE</a>
          <span>{t('site.descriptor')}</span>
          <a href="/privacy" className="hover:text-foreground">{t('landing.footer.privacy')}</a>
        </div>
      </footer>
    </div>
  );
};

/* ── Registration form ──────────────────────────────────────────────── */
const RegisterForm = ({ lang, onDone }: { lang: 'th' | 'en'; onDone: (t: Ticket) => void }) => {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<Role>('local');
  const [company, setCompany] = useState('');
  const [busy, setBusy] = useState(false);
  const [resentTo, setResentTo] = useState<string | null>(null);
  const needsCompany = role === 'venue' || role === 'press' || role === 'partner' || role === 'creator';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (name.trim().length < 2) { toast.error(t('launch.form.nameErr')); return; }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) { toast.error(t('launch.form.emailErr')); return; }
    setBusy(true);
    const { data, error } = await (supabase.rpc as any)('register_launch', {
      p_name: name.trim(), p_email: email.trim(), p_phone: phone.trim() || null, p_role: role,
      p_company: needsCompany ? company.trim() || null : null, p_lang: lang, p_ref: getStoredRef() || null, p_event: EVENT,
    });
    setBusy(false);
    if (!error && data?.already) {
      // Someone (maybe this person, maybe not) already registered this email.
      // register_launch returns no ticket for it: the ticket link goes to that
      // inbox (launch-email 'resend', same reply whatever it finds), never to
      // this screen — and no name is shown, neither the stored one nor the
      // one just typed.
      track('launch_registered', { role, already: true });
      void supabase.functions.invoke('launch-email', { body: { mode: 'resend', email: email.trim() } }).catch(() => {});
      setResentTo(email.trim());
      return;
    }
    if (error || typeof data?.ticket_no !== 'number') { toast.error(t('launch.form.failed')); return; }
    track('launch_registered', { role, already: false });
    // "We have your request" by email — sent once per registration, never blocks the ticket.
    void supabase.functions.invoke('launch-email', { body: { mode: 'received', email: email.trim() } }).catch(() => {});
    onDone({ no: data.ticket_no, name: name.trim(), ...(typeof data.code === 'string' ? { code: data.code } : {}) });
  };

  const input = 'w-full h-12 px-4 rounded-xl bg-background border border-border text-sm focus:outline-none focus:ring-2 focus:ring-ring/30 placeholder:text-muted-foreground/60';

  if (resentTo) return (
    <div role="status" className="rounded-3xl border border-accent/40 bg-accent/10 p-5 md:p-7 space-y-3">
      <p className="font-display font-bold text-lg">{t('site.launch.alreadyTitle')}</p>
      <p className="text-sm text-muted-foreground leading-relaxed">{t('site.launch.alreadyResent')}</p>
      <p className="text-[13px] font-mono-data break-all">{resentTo}</p>
      <button type="button" onClick={() => { setResentTo(null); setEmail(''); }}
        className="text-[12px] text-muted-foreground hover:text-foreground underline underline-offset-4">
        {t('site.launch.otherEmail')}
      </button>
    </div>
  );

  return (
    <form onSubmit={submit} className="rounded-3xl border border-border surface-2 p-5 md:p-7 space-y-4">
      <label className="block">
        <span className="text-[11px] font-mono-data uppercase tracking-[0.18em] text-muted-foreground">{t('launch.form.name')}</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="name" required className={`${input} mt-1.5`} placeholder={t('launch.form.namePh')} />
      </label>
      <label className="block">
        <span className="text-[11px] font-mono-data uppercase tracking-[0.18em] text-muted-foreground">{t('launch.form.email')}</span>
        <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" maxLength={254} autoComplete="email" required className={`${input} mt-1.5`} placeholder="you@example.com" />
      </label>
      <label className="block">
        <span className="text-[11px] font-mono-data uppercase tracking-[0.18em] text-muted-foreground">{t('launch.form.phone')} <span className="normal-case tracking-normal opacity-70">· {t('launch.form.optional')}</span></span>
        <input value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" maxLength={40} autoComplete="tel" className={`${input} mt-1.5`} placeholder="08x xxx xxxx" />
      </label>

      <div>
        <span className="text-[11px] font-mono-data uppercase tracking-[0.18em] text-muted-foreground">{t('launch.form.role')}</span>
        <div className="mt-2 flex flex-wrap gap-2">
          {ROLES.map((r) => (
            <button key={r} type="button" onClick={() => setRole(r)} aria-pressed={role === r}
              className={`px-3.5 h-9 rounded-full text-xs font-bold transition-colors ${role === r ? 'bg-gradient-accent text-accent-foreground' : 'border border-border bg-background text-foreground hover:border-accent/40'}`}>
              {t(`launch.roles.${r}`)}
            </button>
          ))}
        </div>
      </div>

      {needsCompany && (
        <label className="block">
          <span className="text-[11px] font-mono-data uppercase tracking-[0.18em] text-muted-foreground">{t('launch.form.company')} <span className="normal-case tracking-normal opacity-70">· {t('launch.form.optional')}</span></span>
          <input value={company} onChange={(e) => setCompany(e.target.value)} maxLength={120} autoComplete="organization" className={`${input} mt-1.5`} />
        </label>
      )}

      <button type="submit" disabled={busy}
        className="w-full h-12 rounded-xl bg-gradient-accent text-accent-foreground font-bold text-sm disabled:opacity-60 inline-flex items-center justify-center gap-2">
        {busy && <Loader2 className="w-4 h-4 animate-spin" />} {t('launch.form.submit')}
      </button>
      <p className="text-[11px] text-muted-foreground leading-relaxed">{t('launch.form.consent')}</p>
    </form>
  );
};

/* ── The ticket ─────────────────────────────────────────────────────── */
const STATUS_TONE: Record<TicketStatus, string> = {
  requested: 'bg-accent', confirmed: 'bg-emerald-500', waitlist: 'bg-sky-500', declined: 'bg-muted-foreground', checked_in: 'bg-emerald-500',
};

const TicketCard = ({ ticket, weekday, longDate, timeLine, details, onReset }: {
  ticket: Ticket; weekday: string; longDate: string; timeLine: string; details: LaunchDetails | null; onReset: () => void;
}) => {
  const { t } = useTranslation();
  const cardRef = useRef<HTMLDivElement>(null);
  const [saving, setSaving] = useState(false);
  // While the card is being turned into an image the check-in QR is swapped
  // for a note: a saved or shared picture must never be a working entry pass.
  const [exporting, setExporting] = useState(false);

  // Where the request stands — read with the ticket's own code, refreshed
  // whenever the guest comes back to the tab.
  const [status, setStatus] = useState<TicketStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const refresh = async () => {
    if (!ticket.code) return;
    setChecking(true);
    const { data } = await (supabase.rpc as any)('launch_ticket', { p_code: ticket.code });
    setChecking(false);
    if (data?.status) setStatus(data.status as TicketStatus);
  };
  useEffect(() => {
    void refresh();
    const onFocus = () => { if (document.visibilityState === 'visible') void refresh(); };
    document.addEventListener('visibilitychange', onFocus);
    return () => document.removeEventListener('visibilitychange', onFocus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticket.code]);
  const showQr = !!ticket.code && (status === 'confirmed' || status === 'checked_in');

  const copyTicketLink = async () => {
    if (!ticket.code) return;
    try { await navigator.clipboard.writeText(ticketUrl(ticket.code)); toast.success(t('launch.ticket.linkTicketCopied')); } catch { /* nothing to do */ }
  };

  const save = async () => {
    if (!cardRef.current || saving) return;
    setSaving(true);
    setExporting(true);
    try {
      // Let React paint the QR-less card before it is captured.
      await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
      const dataUrl = await htmlToImage.toPng(cardRef.current, { pixelRatio: 2, cacheBust: true });
      setExporting(false);
      const blob = await (await fetch(dataUrl)).blob();
      const res = await shareImage({ blob, filename: `routte-launch-${pad(ticket.no)}.png`, title: t('launch.metaTitle'), text: t('launch.shareText') });
      if (res === 'downloaded') toast.success(t('launch.ticket.saved'));
      if (res === 'failed') toast.error(t('launch.ticket.saveFailed'));
    } catch {
      toast.error(t('launch.ticket.saveFailed'));
    } finally {
      setExporting(false);
      setSaving(false);
    }
  };

  const invite = async () => {
    const url = 'https://routte.to/launch';
    const ok = await shareContent({ title: t('launch.metaTitle'), text: t('launch.shareText'), url });
    if (!ok) {
      try { await navigator.clipboard.writeText(url); toast.success(t('launch.ticket.linkCopied')); } catch { /* nothing to do */ }
    }
    track('launch_invite_shared');
  };

  return (
    <div>
      <div ref={cardRef} className="relative rounded-3xl overflow-hidden bg-background border border-accent/40 shadow-elevated">
        <div className="absolute inset-0 bg-gradient-to-br from-accent/20 via-background to-background" />
        <div className="relative p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-logo text-base">ROUTTE</p>
              <p className="text-[10px] font-mono-data uppercase tracking-[0.24em] text-accent mt-1">{t('launch.ticket.kind')}</p>
            </div>
            <p className="font-mono-data text-sm text-muted-foreground tabular-nums">Nº {pad(ticket.no)}</p>
          </div>
          {ticket.name && (
            <>
              <p className="mt-6 text-[10px] font-mono-data uppercase tracking-[0.2em] text-muted-foreground">{t('launch.ticket.guest')}</p>
              <p className="mt-1 font-display font-bold text-2xl leading-tight break-words">{ticket.name}</p>
            </>
          )}
        </div>

        {/* Perforation */}
        <div className="relative h-6">
          <span className="absolute -left-3 top-0 w-6 h-6 rounded-full bg-background border border-accent/40" />
          <span className="absolute -right-3 top-0 w-6 h-6 rounded-full bg-background border border-accent/40" />
          <span className="absolute left-5 right-5 top-1/2 border-t border-dashed border-border" />
        </div>

        <div className="relative p-6 pt-3 grid grid-cols-2 gap-4">
          <div>
            <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-muted-foreground">{t('launch.when')}</p>
            <p className="mt-1 font-display font-bold">{longDate}</p>
            <p className="text-[12px] text-muted-foreground">{weekday} · {timeLine}</p>
          </div>
          <div>
            <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-muted-foreground">{t('launch.where')}</p>
            <p className="mt-1 font-display font-bold">One Nimman</p>
            <p className="text-[12px] text-muted-foreground">{t('launch.city')}</p>
          </div>
          <div className="col-span-2 flex items-center gap-2 rounded-xl border border-border bg-background/70 px-3 py-2">
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${STATUS_TONE[status ?? 'requested']} ${status === 'requested' || !status ? 'animate-pulse' : ''}`} />
            <p className="text-[12px] flex-1">{status ? t(`launch.ticket.st.${status}`) : t('launch.ticket.status')}</p>
            {ticket.code && status !== 'checked_in' && (
              <button onClick={refresh} disabled={checking} aria-label={t('launch.ticket.refresh')} className="text-muted-foreground hover:text-foreground">
                <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>
          {showQr && exporting && (
            <p className="col-span-2 pt-1 text-[11px] text-muted-foreground text-center">{t('site.launch.qrNotInImage')}</p>
          )}
          {showQr && !exporting && (
            <div className="col-span-2 flex flex-col items-center gap-2 pt-1">
              <div className="rounded-2xl bg-white p-3">
                <QRCodeSVG value={ticketUrl(ticket.code!)} size={176} level="M" />
              </div>
              <p className="text-[11px] text-muted-foreground text-center">{t('launch.ticket.qrNote')}</p>
              <p className="text-[11px] text-muted-foreground/80 text-center">{t('site.launch.qrNotInImage')}</p>
            </div>
          )}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button onClick={save} disabled={saving}
          className="h-11 rounded-xl bg-gradient-accent text-accent-foreground text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} {t('launch.ticket.save')}
        </button>
        <button onClick={invite}
          className="h-11 rounded-xl border border-border text-sm font-semibold inline-flex items-center justify-center gap-2 hover:border-accent/40 transition-colors">
          <Share2 className="w-4 h-4" /> {t('launch.ticket.invite')}
        </button>
      </div>
      <button onClick={() => downloadIcs(details, ticket.name)}
        className="mt-2 w-full h-11 rounded-xl border border-border text-sm font-semibold inline-flex items-center justify-center gap-2 hover:border-accent/40 transition-colors">
        <CalendarPlus className="w-4 h-4" /> {t('launch.ticket.calendar')}
      </button>
      {ticket.code && (
        <button onClick={copyTicketLink} className="mt-3 w-full text-[12px] text-muted-foreground hover:text-foreground inline-flex items-center justify-center gap-1.5">
          <Link2 className="w-3.5 h-3.5" /> {t('launch.ticket.openOther')}
        </button>
      )}
      <button onClick={onReset} className="mt-3 w-full text-[12px] text-muted-foreground hover:text-foreground underline underline-offset-4">
        {t('launch.ticket.another')}
      </button>
    </div>
  );
};

export default Launch;
