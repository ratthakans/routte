// Public shared-route page (routte.to/r/:id) — the app's viral loop.
// Anyone can open it, no account: shows the story-route a friend shared and
// funnels the visitor to "get the app / plan your own day".
import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { MapPin, Clock, Sparkles, Loader2, ArrowRight } from 'lucide-react';
import { fetchSharedRoute, trustedPhotoUrl, type SharedRouteView } from '@/lib/shareRoute';
import { isSampleLocation } from '@/lib/cities';
import { SampleBanner, SampleChip } from '@/components/SampleNotice';
import { getStopImage } from '@/lib/stopImages';
import { handleImgFallback } from '@/lib/imgFallback';
import { track } from '@/lib/analytics';
import { placeText, placeFacts } from '@/lib/experience';
import FactsCard from '@/components/FactsCard';

const SharedRoute = () => {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [shared, setShared] = useState<SharedRouteView | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');

  useEffect(() => {
    if (!id) { setState('missing'); return; }
    fetchSharedRoute(id).then((s) => {
      if (s?.payload?.stops?.length) {
        setShared(s);
        setState('ready');
        track('shared_route_opened', { route: s.name });
      } else {
        setState('missing');
      }
    });
  }, [id]);

  if (state === 'loading') {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (state === 'missing' || !shared) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center px-8 text-center gap-4">
        <span className="font-logo text-lg tracking-[0.2em] text-foreground">ROUTTE</span>
        <p className="text-sm text-muted-foreground">{t('shared.expired')}</p>
        <button onClick={() => navigate('/')} className="px-5 h-11 rounded-full bg-gradient-accent text-accent-foreground font-bold text-sm">
          {t('shared.planOwn')}
        </button>
      </div>
    );
  }

  const route = shared.payload;
  // Sharing a sample Routte is refused now, but older links may still be one.
  const sample = isSampleLocation(route.city) || isSampleLocation(shared.city);

  return (
    <div className="min-h-screen bg-background safe-area-top pb-16">
      <div className="w-full max-w-[480px] mx-auto px-5">
        {/* Brand header */}
        <header className="pt-5 flex items-center justify-between">
          <span className="font-logo text-lg tracking-[0.2em] text-foreground">ROUTTE</span>
          <span className="text-[10px] font-mono-data uppercase tracking-[0.22em] text-accent">{t('shared.label')}</span>
        </header>

        {/* Story hero */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-5">
          <p className="text-[10px] font-mono-data uppercase tracking-[0.24em] text-accent">
            {route.city}{route.daypart ? ` · ${route.daypart}` : ''}
          </p>
          <h1 className="text-3xl font-display font-bold text-foreground leading-tight mt-1">{route.name}</h1>
          {route.concept && (
            <p className="text-sm text-muted-foreground mt-2 leading-relaxed">{route.concept}</p>
          )}
          <p className="text-[11px] text-muted-foreground mt-2 font-mono-data">
            {t('shared.byline', { count: route.stops.length })}
          </p>
        </motion.div>

        {sample && <SampleBanner variant="shared" className="mt-4" />}

        {/* Stops timeline */}
        <div className="mt-6 space-y-3">
          {route.stops.map((s, i) => (
            <motion.div
              key={s.id || i}
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.06, 0.5) }}
              className="rounded-2xl border border-border bg-card overflow-hidden"
            >
              {s.chapterTitle && (
                <p className="px-4 pt-3 text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent">
                  {t('shared.chapter', { n: i + 1 })} · {s.chapterTitle}
                </p>
              )}
              <div className="flex gap-3 p-4 pt-2.5">
                <div className="relative shrink-0">
                  <img
                    src={trustedPhotoUrl(s.photoUrl) || getStopImage(s.imageQuery, s.id, s.name)}
                    alt={s.name}
                    onError={handleImgFallback(s.imageQuery, s.id, s.name)}
                    className="w-16 h-16 rounded-xl object-cover"
                    loading="lazy"
                  />
                  {sample && <SampleChip className="absolute -bottom-1 left-1/2 -translate-x-1/2" />}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-[10px] text-muted-foreground font-mono-data">
                    {s.time && <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" />{s.time}</span>}
                    <span className="inline-flex items-center gap-1"><MapPin className="w-3 h-3" />{s.category}</span>
                  </div>
                  <h3 className="text-sm font-display font-bold text-foreground mt-0.5 truncate">{s.name}</h3>
                  {/* New links carry the line in `why` (see toSharePayload); older ones may still hold the full stop.
                      An interim stop shows facts only. Links made before the facts card put the
                      interim prose in `why` (and carry no `facts`) — that line stays hidden. */}
                  {(() => {
                    const pt = placeText(s);
                    const factsOnly = !pt.show && (!!s.facts || pt.interim);
                    const line = pt.interim
                      ? (s.facts ? s.why : '')
                      : (pt.show && (s.activity || s.description)) || s.why;
                    return (
                      <>
                        {line && <p className="text-[12px] text-muted-foreground mt-0.5 line-clamp-2">{line}</p>}
                        {/* No sample stories on a public link: a link travels without the app's labels around it. */}
                        {factsOnly && <FactsCard compact facts={placeFacts(s)} className="mt-1" />}
                      </>
                    );
                  })()}
                </div>
              </div>
            </motion.div>
          ))}
        </div>

        {/* CTA */}
        <div className="mt-8 rounded-3xl border border-accent/30 bg-gradient-to-br from-accent/12 to-transparent p-5 text-center">
          <div className="inline-flex items-center gap-1.5 text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent">
            <Sparkles className="w-3 h-3" /> {t('shared.poweredBy')}
          </div>
          <h2 className="text-lg font-display font-bold text-foreground mt-2">{t('shared.ctaTitle')}</h2>
          <p className="text-sm text-muted-foreground mt-1">
            {t('shared.ctaBody')}
          </p>
          <button
            onClick={() => { track('shared_route_cta', { route: shared.name }); navigate('/'); }}
            className="mt-4 inline-flex items-center gap-2 px-6 h-12 rounded-full bg-gradient-accent text-accent-foreground font-bold text-sm active:scale-[0.98] transition-transform"
          >
            {t('shared.ctaButton')} <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default SharedRoute;
