import { motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Trophy, Mountain, Share2, Download, X, ChevronLeft, Home as HomeIcon, Sparkles, Bookmark } from 'lucide-react';
import { cityDisplayName } from '@/lib/cities';
import { durationLabel as minutesLabel } from '@/lib/labels';
import confetti from 'canvas-confetti';

import * as htmlToImage from 'html-to-image';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { allRoutes } from '@/data/mockData';
import { useRouteStore } from '@/stores/useRouteStore';
import TripRecapCard from '@/components/TripRecapCard';
import PostTripFeedback from '@/components/PostTripFeedback';
import { stopImage } from '@/lib/stopVisual';
import { supabase } from '@/integrations/supabase/client';
import { track } from '@/lib/analytics';
import { getTierInfo, TIER_META } from '@/lib/passport';
import { isNative } from '@/lib/billing';
import { shareImage } from '@/lib/shareImage';

// "1m" read as one metre as easily as one minute. Words, in the reader's language.
const formatDuration = (ms?: number) => {
  if (!ms || ms < 1000) return '—';
  return minutesLabel(Math.max(1, Math.round(ms / 60000)));
};

const EndTrip = () => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { currentRoute, clearCurrentRoute, clearActiveTrip, addSavedRoute } = useRouteStore();
  const [keptForLater, setKeptForLater] = useState(() => {
    const r = useRouteStore.getState().currentRoute;
    return !!r && useRouteStore.getState().savedRoutes.some((s) => s.id === r.id || (s.name === r.name && s.city === r.city));
  });
  const state = location.state as {
    visited?: number;
    skipped?: number;
    routeId?: string;
    durationMs?: number;
    stopEvents?: Array<{
      stop_id: string;
      poi_id?: string;
      poi_name?: string;
      visited: boolean;
      actual_dwell_minutes?: number;
      skipped_reason?: string;
    }>;
  } | null;

  // No `|| allRoutes[0]`: a generated route id never matches the mock data, so
  // the fallback turned "app was killed mid-trip" into a recap of a Lampang day
  // the user never had — complete with confetti and a saved trip.
  const route = currentRoute || allRoutes.find((r) => r.id === state?.routeId) || null;
  // Optional-chained because this file compiles with strictNullChecks off — the
  // compiler will not point at a null route, and the render below reads several
  // of its fields before the redirect effect gets a turn.
  const visitedCount = state?.visited ?? route?.stops.length ?? 0;
  const heroStop = route?.stops.find((s: any) => s.routeCategory === 'hero') || route?.stops[0];
  const durationLabel = formatDuration(state?.durationMs);
  const completedRealTrip = visitedCount > 0; // don't record abandoned trips

  const [shareOpen, setShareOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  // Sell at the high point, not at the paywall: free members who just
  // finished a great day see the Trip Pass here (post-success), instead of
  // only hitting an upgrade screen when they run out of free routes.
  const [isFreeTier, setIsFreeTier] = useState(false);
  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      try {
        const info = await getTierInfo(user.id);
        setIsFreeTier(info.tier === 'free');
      } catch { /* leave hidden on error */ }
    })();
  }, []);

  // Reached without a route we can actually name → nothing to recap.
  useEffect(() => {
    if (!route) navigate('/home', { replace: true });
  }, [route, navigate]);

  // Reaching the recap ends the trip, however it ended. Leaving the progress
  // behind would make the next "Start This ROUTTE" resume a finished day.
  useEffect(() => { clearActiveTrip(); }, [clearActiveTrip]);

  useEffect(() => {
    if (!route) return;
    if (currentRoute && completedRealTrip) {
      addSavedRoute(currentRoute, true);
    }
    // Persist per-stop feedback (implicit signals) silently
    (async () => {
      const events = state?.stopEvents;
      if (!events?.length) return;
      try {
        const { data: u } = await supabase.auth.getUser();
        if (!u.user) return;
        const rows = events.map((e) => ({
          user_id: u.user!.id,
          route_id: route.id,
          stop_id: e.stop_id,
          poi_id: e.poi_id ?? null,
          poi_name: e.poi_name ?? null,
          visited: e.visited,
          actual_dwell_minutes: e.actual_dwell_minutes ?? null,
          skipped_reason: e.skipped_reason ?? null,
        }));
        await supabase.from('stop_feedback').insert(rows);
      } catch (err) {
        console.warn('stop_feedback insert failed', err);
      }
    })();
    // Ended before the first stop: nothing to celebrate or rate. The screen
    // offers to keep the day for later instead.
    if (!completedRealTrip) return;
    // Open feedback sheet after a beat
    const feedbackTimer = setTimeout(() => setFeedbackOpen(true), 1800);
    const colors = ['#f97316', '#fb923c', '#fdba74', '#ffffff'];
    const fire = (delay: number, opts: confetti.Options) =>
      setTimeout(() => confetti({ colors, ...opts }), delay);
    fire(300, { particleCount: 80, spread: 70, origin: { y: 0.4 } });
    fire(600, { particleCount: 50, angle: 60, spread: 55, origin: { x: 0, y: 0.6 } });
    fire(700, { particleCount: 50, angle: 120, spread: 55, origin: { x: 1, y: 0.6 } });
    return () => clearTimeout(feedbackTimer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleNewRoute = () => {
    clearCurrentRoute();
    navigate('/home');
  };

  const renderCard = async (): Promise<Blob | null> => {
    if (!cardRef.current) return null;
    try {
      const dataUrl = await htmlToImage.toPng(cardRef.current, { pixelRatio: 2, cacheBust: true });
      const res = await fetch(dataUrl);
      return await res.blob();
    } catch (e) {
      console.error('render card failed', e);
      return null;
    }
  };

  // One path for both buttons. The old one raced navigator.share against an
  // expired user gesture and then "saved" the card with an <a download> that
  // WKWebView ignores — announcing success either way. See src/lib/shareImage.ts.
  const [sharing, setSharing] = useState(false);
  const handleShare = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const blob = await renderCard();
      if (!blob) { toast.error(t('endTrip.renderFailed')); return; }
      const res = await shareImage({
        blob,
        filename: `routte-${route.id}.png`,
        title: route.name,
        text: t('endTrip.shareText', { name: route.name, url: 'https://routte.to' }),
      });
      if (res === 'failed') { toast.error(t('endTrip.shareFailed')); return; }
      if (res === 'cancelled') return;
      track('share_completed', { surface: 'recap', route_id: route.id });
      // The OS share sheet is its own confirmation; a silent download is not.
      if (res === 'downloaded') toast.success(t('endTrip.savedToDevice'));
    } finally {
      setSharing(false);
    }
  };

  // Nothing to recap — the effect above is already sending them home, and one
  // painted frame of a fabricated trip is exactly what this screen must not do.
  if (!route) return null;

  // Header pads its own safe-area inset — see RouteView.
  return (
    <div className="min-h-dvh bg-background flex flex-col">
      {/* Header — back to home */}
      <header className="flex items-center justify-between px-5 pt-[max(1rem,env(safe-area-inset-top))] shrink-0">
        <button
          onClick={handleNewRoute}
          className="w-9 h-9 -ml-2 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
          aria-label={t('endTrip.backHome')}
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <span className="text-lg font-logo text-foreground">ROUTTE</span>
        <div className="w-9 h-9" />
      </header>

      <div className="flex-1 flex flex-col items-center justify-center px-5 py-6">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-sm md:max-w-xl space-y-6 text-center">
          {!completedRealTrip ? (
            <>
              <div className="w-16 h-16 rounded-2xl surface-2 border border-border flex items-center justify-center mx-auto">
                <Bookmark className="w-7 h-7 text-accent" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-2xl font-display font-bold text-foreground">{t('endTrip.notYetTitle')}</h1>
                <p className="text-muted-foreground text-sm">{t('endTrip.notYetBody', { name: route.name })}</p>
              </div>
              <button
                onClick={() => { addSavedRoute(route, false); setKeptForLater(true); toast.success(t('route.savedForLater')); }}
                disabled={keptForLater}
                className="w-full h-14 rounded-2xl bg-gradient-accent text-accent-foreground font-display font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Bookmark className="w-4 h-4" /> {keptForLater ? t('route.savedAlready') : t('route.saveForLater')}
              </button>
              <button onClick={handleNewRoute} className="w-full h-12 rounded-2xl border hairline surface-2 text-foreground font-bold text-sm flex items-center justify-center gap-2">
                <HomeIcon className="w-4 h-4" /> {t('endTrip.backHome')}
              </button>
            </>
          ) : (<>
          <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.2, duration: 0.6 }}
            className="w-full h-44 rounded-2xl overflow-hidden relative mx-auto">
            {/* Same as RouteView: the recap's "highlight" should be the stop the
                model marked as the signature moment, not whichever came first. */}
            <img src={stopImage(heroStop)} alt={heroStop?.name || t('endTrip.heroAlt')} className="absolute inset-0 w-full h-full object-cover" loading="lazy" decoding="async" />
            {/* Symmetric radial vignette — keeps focal point dead-center on any aspect */}
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,hsl(var(--background)/0.05)_0%,hsl(var(--background)/0.55)_75%,hsl(var(--background)/0.75)_100%)]" />
            <div className="absolute inset-0 flex items-center justify-center">
              <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.5, type: 'spring', stiffness: 200 }}
                className="w-16 h-16 rounded-2xl bg-accent flex items-center justify-center shadow-lg shadow-accent/30">
                <Trophy className="w-8 h-8 text-accent-foreground" />
              </motion.div>
            </div>
          </motion.div>

          <div className="space-y-1.5">
            <h1 className="text-2xl font-display font-bold tracking-tight text-foreground">{t('endTrip.title')}</h1>
            <p className="text-muted-foreground text-sm">{route.name} — {cityDisplayName(route.city, i18n.language)}</p>
            <p className="text-[11px] text-accent font-medium">{t('endTrip.tagline', { duration: durationLabel })}</p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <Stat label={t('endTrip.stops')} value={`${visitedCount}`} />
            <Stat label={t('endTrip.distancePlanned')} value={route.totalDistance || '—'} />
            <Stat label={t('endTrip.time')} value={durationLabel} />
          </div>

          <div className="p-4 rounded-2xl bg-coral-light border border-accent/10 text-left">
            <div className="flex items-center gap-2 mb-2">
              <Mountain className="w-4 h-4 text-accent" />
              <span className="text-[10px] font-bold text-accent uppercase tracking-wider">{t('endTrip.moment')}</span>
            </div>
            <p className="text-sm text-foreground leading-relaxed">"{route.momentOfDay}"</p>
          </div>

          {/* The best moment to offer more days like this one. Hidden on device
              while the app had no In-App Purchase; it is back now, but pointing
              at Pro rather than the Trip Pass — the pass is not in the App Store
              offering, and a card naming a price for something Apple will not
              sell is the dead end that gets an app rejected. */}
          {isFreeTier && (
            <button
              onClick={() => { track('trip_pass_interest', { from: 'trip_end' }); navigate('/upgrade?from=trip_end'); }}
              className="w-full p-4 rounded-2xl border border-accent/30 bg-gradient-to-br from-accent/12 to-transparent text-left hover:border-accent/50 transition-colors"
            >
              <div className="flex items-center gap-1.5 text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent">
                <Sparkles className="w-3 h-3" /> {t('endTrip.proEyebrow')}
              </div>
              <p className="text-sm text-foreground mt-1.5">
                <span className="font-display font-bold">{TIER_META.pro.name}</span>
                {isNative() ? (
                  <span className="text-muted-foreground"> {t('endTrip.proBody')}</span>
                ) : (
                  <span className="text-muted-foreground"> {TIER_META.pro.price?.replace('/month', t('upgrade.perMonth'))} {t('endTrip.proBody')}</span>
                )}
              </p>
            </button>
          )}

          <button onClick={() => setShareOpen(true)}
            className="w-full h-14 rounded-2xl bg-gradient-accent text-accent-foreground font-display font-bold text-sm hover:opacity-90 transition-opacity flex items-center justify-center gap-2 uppercase tracking-wider glow-accent">
            <Share2 className="w-4 h-4" /> {t('endTrip.shareCard')}
          </button>
          <button onClick={handleNewRoute} className="w-full h-12 rounded-2xl border hairline surface-2 text-foreground font-bold text-sm flex items-center justify-center gap-2">
            <HomeIcon className="w-4 h-4" /> {t('endTrip.backHome')}
          </button>
          <button onClick={() => { clearCurrentRoute(); navigate('/history'); }} className="w-full text-xs text-muted-foreground hover:text-foreground transition-colors">
            {t('endTrip.history')}
          </button>
          </>)}
        </motion.div>
      </div>

      {feedbackOpen && (
        <PostTripFeedback
          routeId={route.id}
          city={route.city}
          onClose={() => setFeedbackOpen(false)}
        />
      )}

      {/* Share sheet */}
      {shareOpen && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }}
          className="fixed inset-0 z-50 bg-foreground/60 backdrop-blur-sm flex flex-col items-center justify-center p-5"
          onClick={() => setShareOpen(false)}
        >
          <button aria-label="Close share" className="absolute top-5 right-5 w-10 h-10 rounded-full bg-background/80 flex items-center justify-center text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => setShareOpen(false)}>
            <X className="w-4 h-4" />
          </button>
          <motion.div initial={{ scale: 0.92, y: 20 }} animate={{ scale: 1, y: 0 }} onClick={(e) => e.stopPropagation()}>
            <TripRecapCard ref={cardRef} route={route} visitedCount={visitedCount} durationLabel={durationLabel} />
          </motion.div>
          <div className="mt-5 flex gap-2 w-full max-w-sm md:max-w-md" onClick={(e) => e.stopPropagation()}>
            <button onClick={handleShare} disabled={sharing} className="flex-1 h-12 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center justify-center gap-2 glow-accent disabled:opacity-60">
              {isNative() ? <Share2 className="w-4 h-4" /> : <Download className="w-4 h-4" />}
              {sharing ? '…' : isNative() ? t('endTrip.share') : t('endTrip.shareOrSave')}
            </button>
          </div>
        </motion.div>
      )}
    </div>
  );
};

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div className="p-3 rounded-2xl border bg-card border-border text-center">
    <span className="text-lg font-display font-bold text-foreground">{value}</span>
    <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground mt-1">{label}</p>
  </div>
);

export default EndTrip;
