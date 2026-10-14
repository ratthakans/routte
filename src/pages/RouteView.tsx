import { AnimatePresence, motion, Reorder, useDragControls } from 'framer-motion';
import { useRef, useState } from 'react';
import { useNavigate, useLocation, Navigate } from 'react-router-dom';
import { ChevronLeft, MapPin, Map, Loader2, Plus, Clock, Footprints, Users, X as XIcon, GripVertical, QrCode, Sparkles, Share2, RotateCw, MoreHorizontal, Bookmark, Lock } from 'lucide-react';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '@/components/ui/dropdown-menu';
import AddStopSheet from '@/components/AddStopSheet';
import TrustBadge from '@/components/TrustBadge';
import LiveChips from '@/components/LiveChips';
import WhyLine from '@/components/WhyLine';
import StartModeSheet from '@/components/StartModeSheet';
import { allRoutes } from '@/data/mockData';
import type { RouteStop, GeneratedRoute } from '@/data/mockData';
import StopModal from '@/components/StopModal';
import { stopImage, stopTypeLabel } from '@/lib/stopVisual';
import { useRouteStore, type TransportMode } from '@/stores/useRouteStore';
import { logPoiInteraction } from '@/lib/interactions';
import { usePassportQR } from '@/components/PassportQRProvider';
import { useRouteSocialProof } from '@/hooks/useRouteSocialProof';
import { invokeFn } from '@/lib/invokeFn';
import { haptic } from '@/lib/haptic';
import { shareContent } from '@/lib/share';
import { categoryLabel, daypartLabel, routeDateLabel, durationLabel } from '@/lib/labels';
import { cityDisplayName, isSampleLocation } from '@/lib/cities';
import { SampleBanner, SampleChip } from '@/components/SampleNotice';
import { createRouteShareLink } from '@/lib/shareRoute';
import { track } from '@/lib/analytics';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';

const DAYPART_START: Record<string, string> = {
  morning: '08:00', afternoon: '13:00', evening: '17:00', night: '20:00',
};

const RouteView = () => {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const { openQR } = usePassportQR();
  const location = useLocation();
  const routeId = (location.state as any)?.routeId;
  const { currentRoute: storeRoute, setCurrentRoute, transport, interests, mood, energy, addSavedRoute, savedRoutes } = useRouteStore();

  // No live route and no explicit routeId → go home without painting anything.
  // The old guard lived in an effect, i.e. after render, while the fallback was
  // `|| allRoutes[0]` — so a cold open of /route with an empty store (app killed
  // by iOS, deep link, refresh) flashed one full frame of a fabricated Lampang
  // route, hero image and all, before bouncing.
  //
  // The redirect itself happens at the bottom, after every hook has run. It used
  // to sit here, above them, which meant the hook order changed with the store:
  // a `clearCurrentRoute()` landing while this screen is mounted would have
  // React throwing on the re-render rather than navigating.
  const missing = !storeRoute && !routeId;
  const currentRoute: GeneratedRoute = storeRoute || allRoutes.find((r) => r.id === routeId) || allRoutes[0];

  const [selectedStop, setSelectedStop] = useState<RouteStop | null>(null);
  const [recomputing, setRecomputing] = useState(false);
  // Every edit fires a recompute and the answers do not come back in order.
  // Removing two stops quickly used to bring the second one back: the first
  // request resolves last and writes its own stop list — the one still
  // containing the stop just deleted — over the newer state. Only the newest
  // request may touch the route.
  const recomputeSeq = useRef(0);
  const [startOpen, setStartOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [addAt, setAddAt] = useState<number>(0);

  const { data: social } = useRouteSocialProof(missing ? undefined : currentRoute.name, currentRoute.city);
  // The route arrives on screen before its writing does. Rather than let six
  // chapter titles and five bridges shove the page around as they land — or
  // show the placeholder name and then swap it under the user's eyes — hold
  // their space with a shimmer until the words are here.
  const writing = (currentRoute as any)._writing === true;
  // Built from the labelled sample catalogue: a preview, not a day to go on.
  const sample = isSampleLocation(currentRoute.city);
  const isSaved = savedRoutes.some((r) => r.id === currentRoute.id || (r.name === currentRoute.name && r.city === currentRoute.city));
  // Thai names are one run of letters with no word spaces, so the old
  // three-words-then-the-rest split put the whole title on line one and cut it.
  const thaiName = /[\u0E00-\u0E7F]/.test(currentRoute.name || '');

  const recompute = async (stops: RouteStop[], optimistic: GeneratedRoute) => {
    if (!currentRoute.center) return;
    const seq = ++recomputeSeq.current;
    setRecomputing(true);
    try {
      const data = await invokeFn<{ stops: any[]; totalDistance: string }>('recompute-route', {
        body: {
          center: currentRoute.center,
          stops: stops.map((s) => ({ ...s })),
          transport: currentRoute.transport || 'walk',
          startTime: DAYPART_START[currentRoute.daypart || 'morning'] || '08:00',
        },
        timeoutMs: 20_000,
        retries: 1,
      });
      if (seq !== recomputeSeq.current) return; // a newer edit already won
      // Folded into the route as it is now, not the one this edit started
      // from: the writing streams in while this call is out, and spreading the
      // render-time copy back over it erased the prose and left the shimmer
      // (_writing) on for good. Only the stops' times and distances — what
      // recompute is for — come from the answer; the function echoes each stop
      // back whole, and that echo predates any prose that has landed since.
      const live = useRouteStore.getState().currentRoute;
      if (!live) return; // cleared meanwhile — nothing to put the answer on
      const updated: GeneratedRoute = {
        ...live,
        stops: data.stops.map((s: any, i: number) => ({
          ...(live.stops.find((x) => x.id === stops[i]?.id) ?? stops[i]),
          time: s.time,
          distance: s.distance,
          dwellMinutes: s.dwellMinutes,
        })),
        totalDistance: data.totalDistance,
      };
      setCurrentRoute(updated);
    } catch {
      if (seq !== recomputeSeq.current) return; // stale failure, stale toast
      toast.error(t('route.recomputeFailed'), {
        action: { label: t('common.retry'), onClick: () => recompute(stops, optimistic) },
      });
    } finally {
      // Leaving the spinner to whichever request is still outstanding.
      if (seq === recomputeSeq.current) setRecomputing(false);
    }
  };

  const handleReplaceStop = async (oldStopId: string, newStop: RouteStop) => {
    const stops = currentRoute.stops.map((s) => (s.id === oldStopId ? { ...newStop, id: s.id } : s));
    const optimistic = { ...currentRoute, stops };
    setCurrentRoute(optimistic);
    setSelectedStop(null);
    haptic('light'); toast.success(t('route.stopSwapped'));
    await recompute(stops, optimistic);
  };

  const handleRemoveStop = async (stopId: string) => {
    if (currentRoute.stops.length <= 2) {
      toast.error(t('route.needTwoStops'));
      return;
    }
    // Undo, because this is a 28px x on a card the user is also dragging and
    // tapping, and Explore already offers undo for far cheaper actions.
    const before = currentRoute;
    const stops = currentRoute.stops.filter((s) => s.id !== stopId);
    const optimistic = { ...currentRoute, stops };
    setCurrentRoute(optimistic);
    haptic('light');
    toast.success(t('route.stopRemoved'), {
      action: {
        label: t('common.undo'),
        onClick: () => { setCurrentRoute(before); recompute(before.stops, before); },
      },
    });
    await recompute(stops, optimistic);
  };

  const handleReorder = (next: RouteStop[]) => {
    // Optimistic local reorder — recompute when user releases (via onDragEnd on items)
    const optimistic = { ...currentRoute, stops: next };
    setCurrentRoute(optimistic);
  };

  const commitReorder = async () => {
    await recompute(currentRoute.stops, currentRoute);
    haptic('light'); toast.success(t('route.orderUpdated'));
  };

  const handleAddStop = async (newStop: RouteStop) => {
    const insertAt = Math.min(addAt, currentRoute.stops.length);
    const stops = [...currentRoute.stops];
    stops.splice(insertAt, 0, { ...newStop, id: `stop_${Date.now()}` });
    const optimistic = { ...currentRoute, stops };
    setCurrentRoute(optimistic);
    setAddOpen(false);
    haptic('light'); toast.success(t('route.stopAdded'));
    await recompute(stops, optimistic);
  };

  // 6/3/1 — 3 stat highlights only
  const totalDwell = currentRoute.stops.reduce((sum, s) => sum + (s.dwellMinutes ?? 0), 0);
  const hours = durationLabel(totalDwell);

  const anchorFor = (insertIndex: number): { lat: number; lng: number } | null => {
    const before = insertIndex > 0 ? currentRoute.stops[insertIndex - 1] : currentRoute.stops[0];
    if (before?.lat && before?.lng) return { lat: before.lat, lng: before.lng };
    if (currentRoute.center) return currentRoute.center;
    return null;
  };

  const openAddAt = (i: number) => { setAddAt(i); setAddOpen(true); };

  // The model already picks one stop as the day's signature moment; use its
  // photo for the hero. stops[0] is just whatever comes first on the clock —
  // usually breakfast, and a café interior is a poor face for the whole route.
  const heroStop = currentRoute.stops.find((s: any) => s.routeCategory === 'hero') || currentRoute.stops[0];
  const heroImg = stopImage(heroStop);

  if (missing) return <Navigate to="/home" replace />;

  // Routte Mode: go with this route by the chosen means.
  const startRoutte = (mode: TransportMode) => {
    const route = { ...currentRoute, transport: mode };
    setCurrentRoute(route);
    // "Added to a Routte" on the venue's Home screen counts people who set
    // off, not everyone a route was merely shown to.
    route.stops.forEach((s) => { void logPoiInteraction(s, 'routed', route.city); });
    track('trip_started', { mode, stops: route.stops.length, from: 'start_sheet' });
    setStartOpen(false);
    navigate('/active-trip');
  };

  // No safe-area-top on the root — the header below already pads itself with
  // max(1rem, env(safe-area-inset-top)). Applying it in both places stacked two
  // status-bar insets and left a dead band above the ROUTTE title.
  const regenerate = () => {
    const st = useRouteStore.getState();
    haptic('light');
    navigate('/generating', {
      state: {
        location: currentRoute.city || st.lastLocation,
        transport: currentRoute.transport || st.transport,
        interests: st.interests,
        mood: st.mood,
        daypart: currentRoute.daypart || st.daypart,
        energy: st.energy,
        picks: [],
        regenerate: true,
      },
    });
  };
  // Keep this day for later — a Routte made for Saturday shouldn't vanish the
  // moment another is made. (Finishing a trip saves it too, as completed.)
  const saveForLater = () => {
    haptic('light');
    addSavedRoute({ ...currentRoute, _writing: undefined } as GeneratedRoute, false);
    track('route_saved', { stops: currentRoute.stops.length });
    toast.success(t('route.savedForLater'));
  };
  const lockedStart = () => { haptic('light'); toast(t('sample.startLocked')); };
  const shareRoute = async () => {
    haptic('light');
    // A sample Routte is made-up places — it stays in the app, never on a public link.
    if (sample) { toast(t('sample.shareLocked')); return; }
    // Mint a real public link (viewable without an account). Falls back to
    // the marketing site if the share RPC is unavailable.
    const url = (await createRouteShareLink(currentRoute)) || 'https://routte.to';
    const ok = await shareContent({ title: `Routte · ${currentRoute.name}`, text: `${currentRoute.name} — ${currentRoute.city}`, url });
    if (ok) track('share_completed', { surface: 'route', route_id: currentRoute.id });
    else { await navigator.clipboard.writeText(url); toast.success(t('route.linkCopied')); }
  };

  return (
    <div className="min-h-dvh bg-background pb-32 md:pb-24 lg:pb-12">
      <div className="w-full max-w-3xl md:max-w-4xl mx-auto md:px-8">
      {/* Header — minimal, Home-aligned */}
      <header className="flex items-center justify-between px-5 pt-[max(1rem,env(safe-area-inset-top))]">
        <button onClick={() => navigate('/home')} className="w-9 h-9 -ml-2 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors" aria-label="Back">
          <ChevronLeft className="w-5 h-5" />
        </button>
        <span className="text-lg font-logo text-foreground">ROUTTE</span>
        <div className="flex items-center -mr-2">
          <button
            onClick={() => openQR('route')}
            aria-label={t('nav.qr')}
            className="w-9 h-9 flex items-center justify-center text-accent hover:opacity-80 transition-opacity"
          >
            <QrCode className="w-[18px] h-[18px]" />
          </button>
          <button onClick={() => navigate('/route-map')} className="w-9 h-9 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors" aria-label="Map">
            <Map className="w-[18px] h-[18px]" />
          </button>
          {/* Doing things to the route (make another, send it) sits one tap
              back; the header keeps only what you reach for while on it. */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="w-9 h-9 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors" aria-label={t('route.more')}>
                <MoreHorizontal className="w-[18px] h-[18px]" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-[180px]">
              <DropdownMenuItem onSelect={saveForLater} disabled={isSaved || writing} className="gap-2">
                <Bookmark className="w-4 h-4" /> {isSaved ? t('route.savedAlready') : t('route.saveForLater')}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={regenerate} className="gap-2">
                <RotateCw className="w-4 h-4" /> {t('route.regenerate')}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={shareRoute} className="gap-2">
                <Share2 className="w-4 h-4" /> {t('route.share')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* HERO — editorial, like Home */}
      <motion.div
        initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}
        className="relative mx-5 mt-4 rounded-3xl overflow-hidden shadow-elevated"
        style={{ height: 'min(38vh, 340px)' }}
      >
        <img src={heroImg} alt="" className="absolute inset-0 w-full h-full object-cover" decoding="async" {...({ fetchpriority: 'high' } as any)} />
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/70 to-background/10" />
        <div className="absolute inset-0 noise" />

        {/* Top chips */}
        <div className="absolute top-4 left-4 right-4 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full glass-strong text-foreground text-[11px] font-semibold">
            <MapPin className="w-3 h-3 text-accent" />
            {cityDisplayName(currentRoute.city, i18n.language)}
            {currentRoute.daypart && <span className="opacity-60">· {daypartLabel(currentRoute.daypart)}</span>}
          </span>
        </div>



        {/* Headline + inline stats */}
        <div className="absolute bottom-5 left-5 right-5">
          <p className="text-[10px] text-accent uppercase tracking-[0.24em] font-bold mb-2">
            {routeDateLabel(currentRoute.date)}
          </p>
          {writing ? (
            <div className="py-1">
              <div className="skeleton h-7 w-52 rounded-lg" />
              <div className="skeleton h-6 w-36 rounded-lg mt-1.5" />
            </div>
          ) : (
            <>
              {/* Thai needs room above the line for ั ิ ่ ้ and the loop of ใ;
                  leading under ~1.2 inside line-clamp's overflow:hidden cut them
                  off, so "ใหม่" read as "ไหม่" and "จดจำ" as "จดจ้า". */}
              {thaiName ? (
                <>
                  <h1 className="font-display font-bold text-foreground leading-[1.3] text-[26px] line-clamp-2">{currentRoute.name}</h1>
                  {currentRoute.concept && (
                    <p className="font-serif-editorial text-foreground/85 leading-[1.4] text-[15px] mt-1 line-clamp-2">{currentRoute.concept.split(/[.。]/)[0]}</p>
                  )}
                </>
              ) : (
                <>
                  <h1 className="font-display font-bold text-foreground tracking-tight leading-[1.05] text-[28px] line-clamp-1">
                    {currentRoute.name.split(' ').slice(0, 3).join(' ')}
                  </h1>
                  <h1 className="font-serif-editorial italic text-foreground leading-[1.1] text-[26px] -mt-0.5 line-clamp-1">
                    {currentRoute.name.split(' ').slice(3).join(' ') || currentRoute.concept?.split('.')[0] || ''}
                  </h1>
                </>
              )}
            </>
          )}

          {/* 3 ambient stats inline */}
          <div className="mt-3 flex items-center gap-3 text-[11px] font-mono-data text-foreground/90">
            <span className="flex items-center gap-1"><MapPin className="w-3 h-3 text-accent" /><span className="font-bold">{currentRoute.stops.length}</span> {t('common.stops')}</span>
            <span className="opacity-40">·</span>
            <span className="flex items-center gap-1"><Footprints className="w-3 h-3 text-accent" /><span className="font-bold">{currentRoute.totalDistance}</span></span>
            <span className="opacity-40">·</span>
            <span className="flex items-center gap-1"><Clock className="w-3 h-3 text-accent" /><span className="font-bold">{hours}</span></span>
          </div>

          {/* Social proof — only when ≥3 saves to avoid lonely "1 save" */}
          {social && social.saves >= 3 && (
            <div className="mt-2 flex items-center gap-2 text-[11px] font-mono-data text-foreground/80">
              <Users className="w-3 h-3 text-accent" />
              <span>{t('route.savedByN', { n: social.saves })}</span>
            </div>
          )}
        </div>
      </motion.div>

      {sample && <SampleBanner variant="route" className="mx-5 mt-4" />}

      {/* Storytelling band — opening line + persona */}
      {(currentRoute.openingLine || (currentRoute.persona && !i18n.language.startsWith('th')) || writing) && (
        <div className="px-5 pt-5">
          <div className="rounded-2xl border border-border/60 surface-2 p-4">
            {writing && !currentRoute.openingLine && (
              <div className="flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-accent shrink-0" />
                <span className="text-[12px] text-muted-foreground">{t('route.writing')}</span>
              </div>
            )}
            {currentRoute.persona && !i18n.language.startsWith('th') && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.2em] text-accent mb-2">
                <Sparkles className="w-3 h-3" /> {t('route.forThe', { persona: currentRoute.persona })}
              </span>
            )}
            {currentRoute.openingLine && (
              <p className="font-serif-editorial italic text-[15px] leading-snug text-foreground/90">
                "{currentRoute.openingLine}"
              </p>
            )}
          </div>
        </div>
      )}

      {/* Section title */}
      <div className="px-5 pt-5 pb-2 flex items-center justify-between gap-2">
        <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground">
          {t('route.thePath')}
        </h2>
        {recomputing && (
          <span className="text-[11px] text-muted-foreground flex items-center gap-1">
            <Loader2 className="w-3 h-3 animate-spin" /> recomputing…
          </span>
        )}
      </div>


      {/* Timeline — reorderable */}
      <div className="px-5 pb-4">
        <Reorder.Group
          axis="y"
          values={currentRoute.stops}
          onReorder={handleReorder}
          className="space-y-2.5"
        >
          {currentRoute.stops.map((stop, i) => (
            <ReorderableStop
              key={stop.id}
              stop={stop}
              index={i}
              total={currentRoute.stops.length}
              writing={writing}
              onOpen={() => setSelectedStop(stop)}
              onRemove={() => handleRemoveStop(stop.id)}
              
              onDragEnd={commitReorder}
            />
          ))}
        </Reorder.Group>

        {/* Single + Add stop button (replaces all dashed slots) */}
        <button
          onClick={() => openAddAt(currentRoute.stops.length)}
          className="w-full mt-4 h-11 rounded-xl border border-border surface-2 hover:border-accent/40 hover:text-foreground text-xs font-bold text-muted-foreground transition-colors flex items-center justify-center gap-1.5 uppercase tracking-wider"
        >
          <Plus className="w-3.5 h-3.5" /> {t('route.addStop')}
        </button>

        {/* Closing storytelling line */}
        {currentRoute.closingLine && (
          <p className="mt-5 px-1 font-serif-editorial italic text-[14px] leading-snug text-muted-foreground text-center">
            "{currentRoute.closingLine}"
          </p>
        )}

        {/* Inline CTA on lg+ — replaces fixed bar */}
        <div className="hidden lg:block pt-6 pb-4">
          <button
            onClick={() => (sample ? lockedStart() : setStartOpen(true))}
            className="w-full h-14 rounded-2xl bg-accent text-accent-foreground font-display font-bold text-sm hover:opacity-90 transition-opacity uppercase tracking-wider shadow-lg shadow-accent/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            {t('route.startCta')}
          </button>
        </div>
      </div>

      </div>


      {/* Floating primary CTA — mobile/tablet only (lg+ uses inline above) */}
      <div /* No md:left-60 here. That offset was written for a sidebar layout this
   screen no longer has — /route is full-bleed, so between md and lg the
   bar was pushed 240px right of a viewport with nothing on its left. */
          className="lg:hidden fixed bottom-0 inset-x-0 z-20 px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:pb-8 bg-gradient-to-t from-background via-background/95 to-transparent">
        <div className="max-w-[440px] mx-auto">
          {sample ? (
            // A sample day can't be walked: the places don't exist. Say so on
            // the button itself, and offer the real thing right under it.
            <>
              <button
                onClick={lockedStart}
                className="w-full h-14 rounded-2xl border border-amber-400/60 bg-card text-foreground font-display font-bold text-[13px] shadow-lg flex items-center justify-center gap-2"
              >
                <Lock className="w-4 h-4 text-amber-300" /> {t('sample.startLocked')}
              </button>
              <button
                onClick={() => { useRouteStore.getState().clearCurrentRoute?.(); useRouteStore.getState().setPreviewOptOut(true); navigate('/home'); }}
                className="mt-2 w-full text-center text-[12px] font-bold text-accent underline underline-offset-2"
              >
                {t('sample.makeReal')}
              </button>
            </>
          ) : (
            <button
              onClick={() => setStartOpen(true)}
              className="w-full h-14 rounded-2xl bg-accent text-accent-foreground font-display font-bold text-sm hover:opacity-90 transition-opacity uppercase tracking-wider shadow-lg shadow-accent/25"
            >
              {t('route.startCta')}
            </button>
          )}
        </div>
      </div>

      <StartModeSheet
        open={startOpen}
        current={currentRoute.transport}
        onClose={() => setStartOpen(false)}
        onStart={startRoutte}
        onWalkMode={() => { setStartOpen(false); navigate('/walk'); }}
      />

      {/* Wrapped so the sheet's exit transition actually runs — unmounting it
          outright made every close a hard cut, while opening was animated. */}
      <AnimatePresence>
        {selectedStop && (
        <StopModal
          stop={selectedStop}
          transport={currentRoute.transport}
          onClose={() => setSelectedStop(null)}
          onReplace={(newStop) => handleReplaceStop(selectedStop.id, newStop)}
          onRemove={currentRoute.stops.length > 2 ? () => handleRemoveStop(selectedStop.id) : undefined}
        />
        )}
      </AnimatePresence>

      {addOpen && (
        <AddStopSheet
          anchor={anchorFor(addAt)}
          transport={currentRoute.transport}
          excludeIds={currentRoute.stops.map((s) => s.placeId).filter(Boolean) as string[]}
          onClose={() => setAddOpen(false)}
          onPick={handleAddStop}
        />
      )}
    </div>
  );
};

/* ──────────────────────────────────────────────────────────── */
/*                       Reorderable card                       */
/* ──────────────────────────────────────────────────────────── */

interface RSProps {
  stop: RouteStop;
  index: number;
  total: number;
  writing: boolean;
  onOpen: () => void;
  onRemove: () => void;
  onDragEnd: () => void;
}

const ReorderableStop = ({ stop, index, total, writing, onOpen, onRemove, onDragEnd }: RSProps) => {
  const { t } = useTranslation();
  const controls = useDragControls();
  const tt = stopTypeLabel(stop);
  const isHero = stop.routeCategory === 'hero';
  const sample = useRouteStore((s) => isSampleLocation(s.currentRoute?.city));

  return (
    <Reorder.Item
      value={stop}
      dragListener={false}
      dragControls={controls}
      onDragEnd={onDragEnd}
      className="list-none"
    >
      <div className="flex gap-3 items-stretch">
        {/* Left: number + line */}
        <div className="flex flex-col items-center pt-3 shrink-0">
          <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-mono-data font-bold ${
            isHero ? 'bg-accent text-accent-foreground' : 'bg-secondary text-foreground/80 border border-border'
          }`}>
            {index + 1}
          </div>
          {index < total - 1 && <div className="w-px flex-1 route-line opacity-30 my-1.5" />}
        </div>

        {/* Card */}
        <div
          className={`relative flex-1 rounded-xl border bg-card overflow-hidden transition-all ${
            isHero ? 'border-transparent hero-stop-ring' : 'border-border'
          }`}
        >
          {/* Drag handle (left edge) */}
          <button
            onPointerDown={(e) => controls.start(e)}
            className="absolute left-0 top-0 bottom-0 w-6 flex items-center justify-center text-muted-foreground/60 hover:text-foreground hover:bg-secondary/60 transition-colors cursor-grab active:cursor-grabbing z-10 touch-none"
            aria-label="Drag to reorder"
          >
            <GripVertical className="w-3.5 h-3.5" />
          </button>

          {/* Tap target */}
          <button onClick={onOpen} className="w-full text-left">
            <div className="flex pl-6">
              <div className="w-24 h-24 flex-shrink-0 relative">
                <img src={stopImage(stop)} alt={stop.name} className="w-full h-full object-cover"  loading="lazy" decoding="async" />
                {isHero && (
                  <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded-full bg-accent text-accent-foreground text-[9px] font-bold uppercase tracking-wider">{t('route.signature')}</span>
                )}
                {sample && <SampleChip className="absolute bottom-1 left-1" />}
                {/* Source badge moved here — never collides with title row */}
                {!sample && stop.trustLevel && (
                  <span className="absolute bottom-1 right-1">
                    <TrustBadge level={stop.trustLevel} />
                  </span>
                )}
              </div>
              <div className="flex-1 p-3 pr-2 min-w-0">
                <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                  <span className="text-[10px] font-bold text-foreground/80">{stop.time}</span>
                  <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold uppercase tracking-wider ${tt.classes}`}>{t(tt.label)}</span>
                  {typeof stop.closesInMin === 'number' && stop.closesInMin > 0 && stop.closesInMin < 60 && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded-full font-bold uppercase tracking-wider bg-amber-400/15 text-amber-300 border border-amber-400/40">
                      {t('route.closesIn', { min: stop.closesInMin })}
                    </span>
                  )}
                  {stop.openNow === false && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded-full font-bold uppercase tracking-wider bg-destructive/15 text-destructive border border-destructive/40">
                      {t('route.closed')}
                    </span>
                  )}
                  <LiveChips live={stop.live} />
                </div>
                {stop.chapterTitle ? (
                  <p className="text-[10px] font-mono-data font-bold uppercase tracking-[0.18em] text-accent/90 truncate">
                    Ch.{index + 1} · {stop.chapterTitle}
                  </p>
                ) : writing ? (
                  <div className="skeleton h-2.5 w-28 rounded-full my-0.5" />
                ) : null}
                <h3 className="font-display font-semibold text-foreground text-[15px] leading-tight truncate">{stop.name}</h3>
                <div className="flex items-center gap-3 text-[11px] text-muted-foreground mt-1">
                  {stop.dwellMinutes ? <span>⏱ ~{stop.dwellMinutes} {t('common.min')}</span> : <span>{categoryLabel(stop.category)}</span>}
                </div>
              </div>
            </div>
          </button>

          {/* Action group — top right (remove only; swap available inside stop detail) */}
          {total > 2 && (
            <div className="absolute top-1.5 right-1.5 flex items-center gap-1 z-10">
              <button
                onClick={(e) => { e.stopPropagation(); onRemove(); }}
                className="w-7 h-7 rounded-full bg-background/85 backdrop-blur-sm border border-border flex items-center justify-center text-muted-foreground hover:text-destructive hover:border-destructive/40 transition-colors"
                aria-label="Remove stop"
                title="Remove"
              >
                <XIcon className="w-3 h-3" />
              </button>
            </div>
          )}

        </div>
      </div>
      <WhyLine why={stop.why} writing={writing} className="ml-9 mt-2" />
      {index < total - 1 && (stop.narrativeBridge ? (
        <p className="ml-9 mt-2 text-[11px] italic font-serif-editorial text-muted-foreground/80 leading-snug">
          ↓ {stop.narrativeBridge}
        </p>
      ) : writing ? (
        <div className="skeleton ml-9 mt-2.5 h-2.5 w-44 rounded-full" />
      ) : null)}
    </Reorder.Item>
  );
};

export default RouteView;
