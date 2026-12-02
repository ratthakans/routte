// /pass/:slug — the sales page for one Route Pass (a Vibe: 4 stops in one neighbourhood).
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { ArrowRight, Check, Clock, Loader2, MapPin, Ticket } from 'lucide-react';
import PageMeta from '@/components/seo/PageMeta';
import { trackPass as track, fetchRoute, startCheckout, passRef, thb, type PassRoute } from '@/lib/pass';
import { PassHeader, PassLoading, PassNotFound } from './PassChrome';
import { useLang } from './useLang';

const PassSales = () => {
  const { t } = useTranslation();
  const lang = useLang();
  const { slug = '' } = useParams<{ slug: string }>();
  const [route, setRoute] = useState<PassRoute | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const ref = passRef();

  useEffect(() => {
    let off = false;
    fetchRoute(slug, lang).then((r) => {
      if (off) return;
      if (r) { setRoute(r); setState('ready'); track('pass_sales_viewed', { slug, ref: ref ?? undefined }); } else setState('missing');
    });
    return () => { off = true; };
  }, [slug, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const buy = async () => {
    if (!route || busy) return;
    setBusy(true); setError(false);
    track('pass_buy_click', { slug, ref: ref ?? undefined });
    const res = await startCheckout(slug, lang);
    if (res.ok) { window.location.assign(res.data.url); return; }
    setBusy(false); setError(true);
  };

  if (state === 'loading') return <PassLoading />;
  if (state === 'missing' || !route) return <PassNotFound />;

  const save = route.storeValue - route.price;
  return (
    <div className="min-h-dvh bg-background text-foreground pb-36">
      <PageMeta path={`/pass/${slug}`} title={t('pass.meta.salesTitle', { title: route.title })} description={t('pass.meta.salesDesc')} />
      <PassHeader />

      <section className="relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(70% 60% at 85% 0%, hsl(var(--accent) / 0.22), transparent 70%)' }} />
        <div className="relative max-w-xl mx-auto px-5 pt-10 pb-8">
          <p className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent">{t('pass.sales.eyebrow', { city: route.city, area: route.area })}</p>
          <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-[11px] font-mono-data uppercase tracking-[0.16em] text-accent">
            <Ticket className="w-3 h-3" /> {t('pass.sales.vibeLabel')} · {t(`pass.vibe.${route.vibe}.name`)}
          </div>
          <h1 className="mt-4 text-4xl md:text-5xl font-display font-bold leading-[1.05] tracking-tight text-balance">{route.title}</h1>
          <p className="mt-4 text-base text-muted-foreground leading-relaxed">{route.blurb}</p>
          {ref && <p className="mt-4 text-[12px] font-mono-data text-muted-foreground">{t('pass.sales.fromHotel')} · <span className="text-foreground">{ref}</span></p>}

          <div className="mt-7 rounded-3xl border border-border bg-card p-5">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-mono-data uppercase tracking-[0.18em] text-muted-foreground">{t('pass.sales.youPay')}</p>
                <p className="mt-1 font-display font-bold text-5xl tabular-nums leading-none">{thb(route.price)}</p>
              </div>
              <div className="text-right">
                <p className="text-[11px] font-mono-data uppercase tracking-[0.18em] text-muted-foreground">{t('pass.sales.storeValue')}</p>
                <p className="mt-1 font-display font-bold text-3xl tabular-nums leading-none text-accent">{thb(route.storeValue)}</p>
              </div>
            </div>
            {save > 0 && <p className="mt-4 rounded-2xl border border-accent/40 bg-accent/10 px-4 py-2.5 text-[13px] font-semibold">{t('pass.sales.saveLine', { save: thb(save) })}</p>}
          </div>
        </div>
      </section>

      <section className="max-w-xl mx-auto px-5">
        <h2 className="text-xl font-display font-bold">{route.kind === 'half' ? t('pass.sales.halfTitle') : t('pass.sales.stopsTitle')}</h2>
        <ol className="mt-5 space-y-3">
          {route.stops.map((s, i) => (
            <motion.li key={s.id} initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.05 }}
              className="rounded-3xl border border-border surface-2 p-5">
              <div className="flex items-center justify-between gap-3 text-[11px] font-mono-data uppercase tracking-[0.16em]">
                <span className="text-accent inline-flex items-center gap-1.5"><Clock className="w-3 h-3" /> {t('pass.sales.stopMeta', { n: s.position, time: s.timeSlot })}</span>
                <span className="text-muted-foreground tabular-nums">{t('pass.sales.valueAt', { value: thb(s.storeValue) })}</span>
              </div>
              <h3 className="mt-2 text-lg font-display font-bold leading-snug">{s.title}</h3>
              <p className="mt-1 text-[13px] text-muted-foreground inline-flex items-center gap-1.5"><MapPin className="w-3 h-3 text-accent shrink-0" /> {s.placeName}</p>
              <div className="mt-3 border-l-2 border-accent/60 pl-3">
                <p className="text-[9px] font-mono-data font-bold uppercase tracking-[0.18em] text-accent">{t('pass.sales.youGet')}</p>
                <p className="text-sm text-foreground/90">{s.menu}</p>
              </div>
            </motion.li>
          ))}
        </ol>
      </section>

      <section className="max-w-xl mx-auto px-5 mt-10">
        <h2 className="text-xl font-display font-bold">{t('pass.sales.howTitle')}</h2>
        <ol className="mt-4 grid gap-3">
          {(['how1', 'how2', 'how3'] as const).map((k, i) => (
            <li key={k} className="flex gap-4 rounded-2xl border border-border p-4">
              <span className="font-mono-data text-accent text-sm font-bold">0{i + 1}</span>
              <div><p className="font-display font-bold">{t(`pass.sales.${k}t`)}</p><p className="text-[13px] text-muted-foreground mt-0.5">{t(`pass.sales.${k}b`)}</p></div>
            </li>
          ))}
        </ol>
        <p className="mt-5 text-[12px] text-muted-foreground leading-relaxed flex gap-2"><Check className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5" /> {t('pass.sales.rules')}</p>
        <p className="mt-2 text-[12px] text-muted-foreground leading-relaxed flex gap-2"><Check className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5" /> {t('pass.sales.trust')}</p>
      </section>

      <div className="fixed bottom-0 inset-x-0 z-30 px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-background via-background/95 to-transparent">
        <div className="max-w-xl mx-auto">
          {error && <p role="alert" className="mb-2 text-[13px] text-destructive text-center">{t('pass.sales.checkoutFailed')}</p>}
          <button onClick={buy} disabled={busy}
            className="w-full h-14 rounded-2xl bg-gradient-accent text-accent-foreground font-display font-bold text-base flex items-center justify-center gap-2 glow-accent active:scale-[0.99] transition-transform disabled:opacity-70">
            {busy ? <><Loader2 className="w-4 h-4 animate-spin" /> {t('pass.sales.buying')}</> : <>{t('pass.sales.buy')} · {thb(route.price)} <ArrowRight className="w-4 h-4" /></>}
          </button>
          <p className="mt-2 text-[11px] text-muted-foreground text-center">{t('pass.sales.buyNote')}</p>
        </div>
      </div>
    </div>
  );
};

export default PassSales;
