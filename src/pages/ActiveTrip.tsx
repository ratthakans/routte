import { motion, AnimatePresence } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { categoryLabel, moodLabel } from '@/lib/labels';
import { placeText, placeFacts } from '@/lib/experience';
import FactsCard from '@/components/FactsCard';
import SampleStory from '@/components/SampleStory';
import { loadSampleStories, poiIdOf } from '@/lib/sampleStories';
import WalkFreeBadge from '@/components/WalkFreeBadge';
import { toast } from 'sonner';
import { Check, SkipForward, MapPin, Clock, ChevronRight, Flag, Navigation, ExternalLink, QrCode, Repeat2, Footprints } from 'lucide-react';
import { stopImage } from '@/lib/stopVisual';
import { useRouteStore, resumeOrFresh } from '@/stores/useRouteStore';
import { allRoutes, type RouteStop } from '@/data/mockData';
import { useGps, distanceMeters, formatDistance, etaMinutes, vibrate, speak } from '@/lib/geo';
import { track } from '@/lib/analytics';
import { haptic } from '@/lib/haptic';
import { navigateTo } from '@/lib/openMaps';
import { ensureNotifPermission, notifyNextStop } from '@/lib/tripNotify';
import { logPoiInteraction } from '@/lib/interactions';
import SwapStopSheet from '@/components/SwapStopSheet';
import LiveChips from '@/components/LiveChips';
import WhyLine from '@/components/WhyLine';
import { usePassportQR } from '@/components/PassportQRProvider';

type StopEvent = {
  stop_id: string;
  poi_id?: string;
  poi_name?: string;
  visited: boolean;
  actual_dwell_minutes?: number;
  skipped_reason?: string;
};

const ActiveTrip = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { currentRoute, voiceCues, replaceStop, removeStop, adoptActiveTrip, saveActiveTrip } = useRouteStore();
  const { openQR } = usePassportQR();

  // No live route (refresh / OS memory-kill / deep link) → don't start a mock trip.
  useEffect(() => { if (!currentRoute) navigate('/home', { replace: true }); }, [currentRoute, navigate]);

  const route = currentRoute || allRoutes[0];
  const stops = route.stops;

  // Resume rather than restart. A trip is walked over hours with the app in the
  // background half that time, and iOS reclaims backgrounded apps — before this,
  // coming back after a spell in Google Maps put the user at stop 1 with every
  // check-in erased. beginActiveTrip returns existing progress for this route
  // (under a day old) or a fresh start; the lazy initialiser runs it once.
  const [saved] = useState(() =>
    // Without a live route we're one render from bouncing to /home — don't
    // stamp progress for the mock fallback over a real trip that's paused.
    currentRoute
      ? resumeOrFresh(useRouteStore.getState().activeTrip, currentRoute.id)
      : { routeId: '', currentIndex: 0, visited: [], skipped: [], stopEvents: [], startedAt: Date.now() },
  );
  // Written from an effect, not the initialiser above: a store write during
  // render re-rendered RouteView while this screen was still mounting.
  useEffect(() => { if (currentRoute) adoptActiveTrip(saved); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Stops can be removed between sessions, so a stored index can point past the
  // end — that would render `current` as undefined and blank the screen.
  const [currentIndex, setCurrentIndex] = useState(() => Math.min(saved.currentIndex, Math.max(0, stops.length - 1)));
  const [visited, setVisited] = useState<Set<number>>(() => new Set(saved.visited));
  const [skipped, setSkipped] = useState<Set<number>>(() => new Set(saved.skipped));

  const current = stops[currentIndex];
  // Every stop's sample story (if any) in one read, ≤ 100 ids a request.
  const stopPoiIds = stops.map(poiIdOf).filter((x): x is string => !!x).join(',');
  useEffect(() => { if (stopPoiIds) loadSampleStories(stopPoiIds.split(',')); }, [stopPoiIds]);
  const isLast = currentIndex >= stops.length - 1;
  const allDone = currentIndex >= stops.length;

  const [bouncing, setBouncing] = useState(false);
  // The trip's own clock, not this mount's — otherwise a relaunch would report
  // the recap duration as "2m" for a day that took six hours.
  const [tripStart] = useState(saved.startedAt);

  // Ask for notification permission once when the trip starts — the moment a
  // member can see why ("next stop" nudges). iOS shows one dialog for local and
  // push alike; register the device for push right after the answer.
  useEffect(() => {
    void ensureNotifPermission().then(() => import('@/lib/push').then((m) => m.askForPush())).catch(() => {});
  }, []);
  const [stopStart, setStopStart] = useState(() => Date.now());
  const [stopEvents, setStopEvents] = useState<StopEvent[]>(() => (saved.stopEvents as StopEvent[]) || []);
  const [arrivedLogged, setArrivedLogged] = useState<Set<number>>(new Set());

  // Live GPS
  const gps = useGps(true);
  const transport = route.transport || 'walk';
  const liveMeters = useMemo(() => {
    if (!gps.position || !current?.lat || !current?.lng) return null;
    return distanceMeters(gps.position, { lat: current.lat, lng: current.lng });
  }, [gps.position, current]);

  // Auto-arrive haptic + analytics when within 80m
  const arrived = liveMeters !== null && liveMeters < 80;
  useEffect(() => {
    if (arrived) {
      vibrate([60, 40, 60]);
      if (!arrivedLogged.has(currentIndex)) {
        track('stop_arrived', { stop_id: current?.id, poi_name: current?.name, route_id: route.id });
        setArrivedLogged((p) => new Set(p).add(currentIndex));
        if (voiceCues && current?.name) {
          speak(t('activeTrip.arrivingAt', { name: current.name }));
        }
      }
    }
  }, [arrived]); // eslint-disable-line react-hooks/exhaustive-deps

  // Reconnection toast (transient)
  const prevStatus = useRef(gps.status);
  useEffect(() => {
    if (prevStatus.current !== 'reconnecting' && gps.status === 'reconnecting') {
      toast.message(t('activeTrip.reconnectingToast'), { duration: 2000 });
    }
    if (prevStatus.current === 'reconnecting' && gps.status === 'live') {
      toast.success(t('activeTrip.reconnectedToast'), { duration: 1500 });
    }
    prevStatus.current = gps.status;
  }, [gps.status, t]);

  const [swapOpen, setSwapOpen] = useState(false);
  const nextStop = !isLast ? stops[currentIndex + 1] : null;

  const handleSwapReplace = (newStop: RouteStop) => {
    if (!nextStop) return;
    replaceStop(nextStop.id, newStop);
    track('swap_accepted', { from: nextStop.id, to: newStop.id });
    toast.success(t('activeTrip.nextStopChanged', { name: newStop.name }));
  };

  const handleSwapSkip = () => {
    if (!nextStop) return;
    removeStop(nextStop.id);
    track('stop_skipped', { stop_id: nextStop.id, reason: 'swap_sheet_skip' });
    toast.success(t('activeTrip.skippedNextStop'));
  };

  // Reset stop timer when index advances
  useEffect(() => {
    setStopStart(Date.now());
  }, [currentIndex]);

  // Mirror progress into the persisted store after every change, so whatever
  // the OS does next costs the user nothing.
  useEffect(() => {
    saveActiveTrip({
      currentIndex,
      visited: [...visited],
      skipped: [...skipped],
      stopEvents: stopEvents as unknown[],
    });
  }, [currentIndex, visited, skipped, stopEvents, saveActiveTrip]);

  // Say so, once — silently landing someone on stop 4 reads as a bug.
  useEffect(() => {
    if (saved.currentIndex > 0) toast.message(t('activeTrip.resumed', { n: saved.currentIndex + 1 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const recordStop = (visitedFlag: boolean, reason?: string): StopEvent[] => {
    const dwellMin = Math.max(0, Math.round((Date.now() - stopStart) / 60000));
    const ev: StopEvent = {
      stop_id: current?.id ?? String(currentIndex),
      poi_id: (current as any)?.poi_id,
      poi_name: current?.name,
      visited: visitedFlag,
      actual_dwell_minutes: dwellMin,
      skipped_reason: reason,
    };
    const next = [...stopEvents, ev];
    setStopEvents(next);
    return next;
  };

  const buildEndState = (events: StopEvent[], visitedDelta: number, skippedDelta: number) => ({
    visited: visited.size + visitedDelta,
    skipped: skipped.size + skippedDelta,
    routeId: route.id,
    durationMs: Date.now() - tripStart,
    stopEvents: events,
  });

  // Guard against a double-tap (shaky hand / lag) firing the advance twice —
  // which would double-record the stop and skip the next one unseen. Reset
  // whenever we actually land on a new stop.
  const advancing = useRef(false);
  useEffect(() => { advancing.current = false; }, [currentIndex]);

  const handleComplete = () => {
    if (advancing.current) return;
    advancing.current = true;
    setBouncing(true);
    vibrate(30);
    setTimeout(() => setBouncing(false), 400);
    setVisited(prev => new Set(prev).add(currentIndex));
    const events = recordStop(true);
    track('stop_completed', { stop_id: current?.id, route_id: route.id });
    if (current) logPoiInteraction(current, 'visited', route.city);
    if (isLast) {
      navigate('/end-trip', { state: buildEndState(events, 1, 0) });
    } else {
      if (nextStop) notifyNextStop(nextStop.name);
      setTimeout(() => setCurrentIndex(prev => prev + 1), 300);
    }
  };

  const handleSkip = () => {
    if (advancing.current) return;
    advancing.current = true;
    setSkipped(prev => new Set(prev).add(currentIndex));
    const events = recordStop(false, 'user_skipped');
    track('stop_skipped', { stop_id: current?.id, route_id: route.id });
    if (current) logPoiInteraction(current, 'skipped', route.city);
    if (isLast) {
      navigate('/end-trip', { state: buildEndState(events, 0, 1) });
    } else {
      const idx = currentIndex;
      const name = current?.name || t('activeTrip.stopFallback');
      setCurrentIndex(prev => prev + 1);
      toast(t('activeTrip.skippedName', { name }), {
        action: {
          label: t('common.undo'),
          onClick: () => {
            setSkipped(prev => { const n = new Set(prev); n.delete(idx); return n; });
            setStopEvents(prev => prev.slice(0, -1));
            setCurrentIndex(idx);
          },
        },
      });
    }
  };

  const [confirmEnd, setConfirmEnd] = useState(false);
  const handleEndTrip = () => {
    // Two-tap confirm — a single mis-tap shouldn't end the whole trip.
    if (!confirmEnd) {
      setConfirmEnd(true);
      haptic('medium');
      setTimeout(() => setConfirmEnd(false), 3000);
      return;
    }
    navigate('/end-trip', { state: buildEndState(stopEvents, 0, 0) });
  };


  const handleNavigate = () => {
    haptic('light');
    navigateTo({ lat: current?.lat, lng: current?.lng, label: current?.name });
  };

  if (allDone) return null;

  return (
    <div className="min-h-dvh bg-background flex flex-col">
      <header className="sticky top-0 z-10 bg-background/80 backdrop-blur-xl border-b border-border/50 safe-area-top">
        <div className="flex items-center justify-between px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="text-sm font-logo text-foreground">ROUTTE</span>
            {/* GPS Precision + Status Indicator */}
            {(() => {
              const dotColor = gps.status === 'live' ? 'bg-emerald-400' : gps.status === 'reconnecting' ? 'bg-amber-400' : gps.status === 'paused' ? 'bg-muted-foreground' : 'bg-destructive';
              const label = gps.status === 'live'
                ? (gps.accuracy ? t('activeTrip.gpsLiveAccuracy', { m: Math.round(gps.accuracy) }) : t('activeTrip.gpsLive'))
                : gps.status === 'reconnecting' ? t('activeTrip.gpsReconnecting')
                : gps.status === 'paused' ? t('activeTrip.gpsPaused')
                : gps.error ? t('activeTrip.gpsOff') : t('activeTrip.gpsLocating');
              return (
                <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-accent/10 border border-accent/20">
                  <motion.span
                    className={`w-1.5 h-1.5 rounded-full ${dotColor}`}
                    animate={{ opacity: gps.status === 'live' ? [0.5, 1, 0.5] : [0.3, 0.8, 0.3] }}
                    transition={{ repeat: Infinity, duration: gps.status === 'reconnecting' ? 0.7 : 1.4 }}
                  />
                  <span className="text-[9px] font-bold text-accent">{label}</span>
                </div>
              );
            })()}
          </div>
          {/* The trip screens carry no bottom nav, so without this the QR was
              unreachable at exactly the moment it is needed: inside the partner
              venue the app just walked you to. */}
          <button
            onClick={() => openQR('active_trip')}
            aria-label={t('nav.qr')}
            className="ml-auto mr-2 h-8 px-3 rounded-full bg-gradient-accent text-accent-foreground text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5"
          >
            <QrCode className="w-3 h-3" /> {t('nav.qr')}
          </button>
          <button onClick={handleEndTrip}
            className={`px-3 py-1.5 rounded-full border text-[10px] font-bold uppercase tracking-wider transition-colors ${
              confirmEnd
                ? 'bg-destructive text-destructive-foreground border-destructive'
                : 'border-destructive/50 text-destructive hover:bg-destructive/10'
            }`}>
            <Flag className="w-3 h-3 inline mr-1" />
            {confirmEnd ? t('activeTrip.tapToConfirm') : t('activeTrip.endTrip')}
          </button>
        </div>
        <div className="h-1 bg-secondary">
          <motion.div className="h-full bg-accent" initial={{ width: '0%' }} animate={{ width: `${((currentIndex) / stops.length) * 100}%` }} transition={{ duration: 0.5 }} />
        </div>
        {gps.status === 'error' && (
          <div className="px-5 py-2 bg-destructive/10 border-b border-destructive/20 text-center">
            <p className="text-[11px] text-destructive">
              {t('activeTrip.locationOff')}
            </p>
          </div>
        )}
      </header>

      <div className="w-full max-w-2xl mx-auto flex items-center justify-center gap-2 px-5 py-4">
        {stops.map((_, i) => (
          <div key={i} className={`w-2.5 h-2.5 rounded-full transition-all duration-300 ${
            i === currentIndex ? 'bg-accent scale-125' : visited.has(i) ? 'bg-accent/40' : skipped.has(i) ? 'bg-muted-foreground/30' : 'bg-border'
          }`} />
        ))}
      </div>

      <div className="flex-1 px-5 pb-5 w-full max-w-2xl mx-auto">
        <AnimatePresence mode="wait">
          <motion.div key={currentIndex} initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -50 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }} className="space-y-4">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-1 rounded-full bg-accent/10 text-accent text-xs font-bold">
                {current.chapterTitle ? t('activeTrip.chapter', { n: currentIndex + 1, title: current.chapterTitle }) : t('activeTrip.stopOf', { n: currentIndex + 1, total: stops.length })}
              </span>
              {current.routeCategory === 'hero' && (
                <span className="px-2.5 py-1 rounded-full bg-gradient-accent text-accent-foreground text-[10px] font-bold uppercase tracking-wider">★ {t('activeTrip.signature')}</span>
              )}
              <span className="text-xs text-muted-foreground flex items-center gap-1"><Clock className="w-3 h-3" />{current.time}</span>
            </div>
            <div className={`w-full h-52 rounded-2xl overflow-hidden relative ${current.routeCategory === 'hero' ? 'ring-2 ring-accent shadow-lg shadow-accent/30' : ''}`}>
              <img src={stopImage(current)} alt={current.name} className="w-full h-full object-cover"  loading="lazy" decoding="async" />
              <div className="absolute inset-0 bg-gradient-to-t from-card/60 to-transparent" />
              <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between">
                <span className="px-2.5 py-1 rounded-full bg-accent/90 text-accent-foreground text-[10px] font-bold uppercase tracking-wider">{categoryLabel(current.category)}</span>
                {moodLabel(current.mood) && <span className="px-2.5 py-1 rounded-full bg-card/80 backdrop-blur-sm text-foreground text-[10px] font-medium">{moodLabel(current.mood)}</span>}
              </div>
            </div>
            <div className="space-y-2">
              <h1 className="text-xl font-display font-bold text-foreground">{current.name}</h1>
              <LiveChips live={current.live} withNote />
              {placeText(current).show && current.description && <p className="text-sm text-muted-foreground leading-relaxed">{current.description}</p>}
              {!placeText(current).show && (current.facts || current.textOrigin === 'interim') && (
                <>
                  <FactsCard facts={placeFacts(current)} />
                  <SampleStory poiId={poiIdOf(current)} />
                </>
              )}
              <WhyLine why={current.why} className="pt-1" />
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <span>{categoryLabel(current.category)}</span>
                <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{current.distance === 'Start' ? t('route.startPoint') : current.distance}</span>
              </div>
            </div>

            {/* The story speaks during the trip, not just in the recap */}
            {current.routeCategory === 'hero' && route.momentOfDay && (
              <div className="px-4 py-3 rounded-xl border border-accent/35 bg-gradient-to-r from-accent/15 to-accent/5">
                <p className="text-[9px] uppercase tracking-[0.2em] font-bold text-accent">{t('activeTrip.theMoment')}</p>
                <p className="mt-1 text-sm leading-snug italic font-serif-editorial text-foreground/90">
                  “{route.momentOfDay}”
                </p>
              </div>
            )}
            {current.narrativeBridge && current.routeCategory !== 'hero' && (
              <p className="text-[13px] italic font-serif-editorial text-muted-foreground/90 leading-snug">
                {current.narrativeBridge}
              </p>
            )}

            {/* Live GPS distance/ETA */}
            {liveMeters !== null && (
              <div className={`p-3 rounded-xl border flex items-center gap-3 transition-colors ${liveMeters < 80 ? 'bg-gradient-accent text-accent-foreground border-transparent' : 'surface-2 border-border'}`}>
                <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${liveMeters < 80 ? 'bg-background/20' : 'bg-accent/10'}`}>
                  <Navigation className={`w-4 h-4 ${liveMeters < 80 ? '' : 'text-accent'}`} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider opacity-80">
                    {liveMeters < 80 ? t('activeTrip.arrived') : t('activeTrip.liveDistance')}
                  </p>
                  <p className="text-sm font-bold">
                    {formatDistance(liveMeters)} · {t('activeTrip.etaLine', { min: etaMinutes(liveMeters, transport), transport: t(`profile.transports.${transport}`) })}
                  </p>
                </div>
                {liveMeters < 80 && (
                  <button onClick={handleComplete} className="px-3 h-9 rounded-lg bg-background/20 text-current text-xs font-bold">
                    {t('activeTrip.checkIn')}
                  </button>
                )}
              </div>
            )}

            <button onClick={handleNavigate}
              className="w-full h-11 rounded-xl bg-accent/10 border border-accent/20 text-accent text-sm font-medium hover:bg-accent/20 transition-colors duration-200 flex items-center justify-center gap-2">
              <Navigation className="w-4 h-4" />{t('activeTrip.openInMaps')}<ExternalLink className="w-3 h-3" />
            </button>
            {/* Walk Mode as a detour: an hour on foot around here, then back to
                this Routte exactly where it was left. */}
            <button
              onClick={() => {
                const at = gps.position ?? (current.lat != null && current.lng != null ? { lat: current.lat, lng: current.lng } : null);
                navigate('/walk', { state: at ? { ...at, fromTrip: true } : { fromTrip: true } });
              }}
              className="w-full h-11 rounded-xl border border-border surface-2 text-foreground text-sm font-medium hover:border-accent/40 transition-colors flex items-center justify-center gap-2"
            >
              <Footprints className="w-4 h-4 text-accent" />{t('activeTrip.walkAround')} <WalkFreeBadge />
            </button>
            <div className="flex flex-wrap gap-2">
              {(placeText(current).show ? current.highlights ?? [] : []).map(h => (
                <span key={h} className="px-2.5 py-1 rounded-full bg-coral-light text-accent text-xs font-medium">{h}</span>
              ))}
            </div>
            {!isLast && (
              <div className="p-3 rounded-xl bg-secondary/50 border border-border/50 flex items-center gap-3">
                <ChevronRight className="w-4 h-4 text-muted-foreground" />
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{t('activeTrip.next')}</span>
                  <p className="text-xs font-medium text-foreground truncate">{stops[currentIndex + 1].name}</p>
                </div>
                <div className="ml-auto text-right">
                  <span className="text-[10px] text-muted-foreground block">{stops[currentIndex + 1].time}</span>
                  <span className="text-[9px] text-accent font-medium">~{stops[currentIndex + 1].distance}</span>
                </div>
                <button
                  onClick={() => setSwapOpen(true)}
                  aria-label={t('activeTrip.swap.title')}
                  className="w-8 h-8 rounded-full surface-2 border border-border text-foreground flex items-center justify-center hover:bg-secondary transition-colors"
                >
                  <Repeat2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <SwapStopSheet
        open={swapOpen}
        onClose={() => setSwapOpen(false)}
        currentStop={nextStop}
        onReplace={handleSwapReplace}
        onSkip={handleSwapSkip}
        transport={transport}
      />

      <div className="sticky bottom-0 px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] bg-background/90 backdrop-blur-xl border-t border-border/50">
        <div className="w-full max-w-2xl mx-auto flex gap-3">
          <button onClick={handleSkip} className="flex-1 h-14 rounded-2xl border-2 border-border text-foreground font-semibold text-sm hover:bg-secondary transition-colors duration-200 flex items-center justify-center gap-2">
            <SkipForward className="w-5 h-5" />{t('common.skip')}
          </button>
          <motion.button onClick={handleComplete}
            animate={bouncing ? { scale: [1, 1.08, 0.96, 1] } : {}}
            transition={{ duration: 0.4 }}
            className="flex-[2] h-14 rounded-2xl bg-accent text-accent-foreground font-display font-bold text-sm hover:opacity-90 transition-opacity duration-200 flex items-center justify-center gap-2 uppercase tracking-wider shadow-lg shadow-accent/25">
            <Check className="w-5 h-5" />{isLast ? t('activeTrip.finishTrip') : t('activeTrip.doneNext')}
          </motion.button>
        </div>
      </div>
    </div>
  );
};

export default ActiveTrip;
