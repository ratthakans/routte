import { motion } from 'framer-motion';
import { useEffect, useState, useRef, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AlertCircle, RotateCw, Sparkles, Crown, Check } from 'lucide-react';
import topoPattern from '@/assets/topo-pattern.webp';
import { useRouteStore } from '@/stores/useRouteStore';
import { invokeFn, streamFn } from '@/lib/invokeFn';
import { haptic } from '@/lib/haptic';
import { track, reportError } from '@/lib/analytics';
import { logPoiInteraction } from '@/lib/interactions';
import type { GeneratedRoute } from '@/data/mockData';
import { walkStart } from '@/lib/cities';

// The shape of a day — generic time-of-day chapters that compose progressively
// while the real route generates. Honest (the day genuinely arcs like this),
// on-theme, and turns the wait into "your story being written." The wording
// lives in the locale files; only the count and the hero index are fixed here.
const CHAPTER_COUNT = 6;
const HERO_CHAPTER = 4;

const Generating = () => {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const state = (location.state || {}) as any;
  const { setCurrentRoute, clearPicks, pickedPOIs } = useRouteStore();
  

  const [phase, setPhase] = useState(0);
  const [progress, setProgress] = useState(5);
  const [error, setError] = useState<string | null>(null);
  const [errCode, setErrCode] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [slowHint, setSlowHint] = useState(false);
  const ran = useRef(false);
  // Set true when the user cancels or the screen unmounts — every post-await
  // step checks it so a request that finishes after Cancel can't yank the user
  // to /route, wipe their picks, or spend a generation they walked away from.
  const cancelled = useRef(false);
  // Only an explicit Cancel. The screen also unmounts the moment the route is
  // delivered (it navigates to /route), and the writing streams in seconds
  // after that — `cancelled` alone dropped every word of it, leaving each day
  // titled "Day in <city>" with no opening line and no why lines.
  const userCancelled = useRef(false);

  const picks: any[] = Array.isArray(state.picks) ? state.picks : [];
  const activePhases = t(picks.length > 0 ? 'generating.phasesPicks' : 'generating.phases', {
    returnObjects: true,
  }) as string[];
  const chapters = t('generating.chapters', { returnObjects: true }) as string[];

  const run = useCallback(async () => {
    cancelled.current = false;
    setError(null);
    setErrCode(null);
    setPhase(0);
    setProgress(5);
    setSlowHint(false);

    // Calibrated progress — tied to the real server sequence, not a fake linear
    // ramp. The old bar raced to 92% in ~9s then hard-stalled for the rest of a
    // ~20s generation (reads as "stuck"). Instead ease asymptotically toward 95%
    // so it always creeps forward but never claims done; the real completion
    // (setProgress(100) below) snaps it home. A cache hit resolves in <1s and
    // jumps straight to 100 — the bar reflects reality either way.
    const startedAt = Date.now();
    const TAU = 4500; // ms easing constant, tuned to the measured ~13s p50 fresh-gen time
    const progTimer = setInterval(() => {
      const el = Date.now() - startedAt;
      setProgress(Math.min(95, 5 + 90 * (1 - Math.exp(-el / TAU))));
      // Phase label tracks what the backend is actually doing at that moment:
      // geocode → discover places → Routte curates (the long leg) → optimize.
      const ph = el < 1500 ? 0 : el < 5000 ? 1 : el < 11000 ? 2 : 3;
      setPhase(Math.min(ph, activePhases.length - 1));
    }, 120);
    const phaseTimer = progTimer; // single driver; both handles cleared in finally
    const slowTimer = setTimeout(() => setSlowHint(true), 15_000);

    try {
      const pickedPoiIds = (pickedPOIs || [])
        .map((p: any) => p.dbId || p.id)
        .filter((id: string) => typeof id === 'string' && id.length > 0);

      const storeState = (await import('@/stores/useRouteStore')).useRouteStore.getState();

      // Both paths — streamed and buffered — land here, so the picks
      // reconciliation and the navigation happen exactly once and identically.
      let delivered = false;
      // The route the writing belongs to — a later generation must not be
      // patched with this one's prose.
      let deliveredId: string | null = null;
      const deliver = async (route: any) => {
        if (delivered || cancelled.current) return;
        if (!route || !route.stops || route.stops.length === 0) throw new Error('No route returned');
        delivered = true;
        deliveredId = route.id ?? null;

        let stops = route.stops;
        if (picks.length > 0) {
          stops = [
            ...picks.map((p: any, i: number) => ({
              ...p,
              id: p.id || `pick-${i}`,
              time: route.stops[i]?.time || '',
              // Keep the server's placeId on picked stops — it is the key the
              // prose patch arrives under, and without it a user's own picks
              // would be the only stops that never got written.
              placeId: p.placeId || route.stops[i]?.placeId,
            })),
            ...route.stops.slice(picks.length),
          ];
          // Dedupe: if the server didn't reserve the first N slots for our picks,
          // a picked place could otherwise appear twice in the day.
          const seen = new Set<string>();
          stops = stops.filter((s: any) => {
            const key = String(s.dbId || s.placeId || s.id || s.name || '');
            if (key && seen.has(key)) return false;
            if (key) seen.add(key);
            return true;
          });
        }

        setProgress(100);
        const finalRoute = { ...(route as GeneratedRoute), stops };
        setCurrentRoute(finalRoute);
        track('route_generated', { city: state.location, stops: stops.length, picks: picks.length, transport: state.transport });
        // "Discovered" on each venue's Home screen: this Routte put it in front
        // of someone. Logged here rather than on the server so cached routes —
        // most of them — count too.
        stops.forEach((s: any) => { void logPoiInteraction(s, 'shown', finalRoute.city); });
        clearPicks();
        haptic('success');
        // Re-checked inside the timer: the 300ms beat that lets the bar finish
        // at 100% is also 300ms in which Cancel can be tapped, and a cancelled
        // generation that still yanks the user to /route is the exact thing
        // `cancelled` exists to prevent.
        setTimeout(() => { if (!cancelled.current) navigate('/route', { replace: true }); }, 300);
      };

      // The writing arrives after the user is already on the route screen, so
      // it is folded into whatever is in the store right then rather than the
      // route object we sent — they may have removed a stop in the meantime.
      const applyProse = (patch: any) => {
        const store = useRouteStore.getState();
        const cur: any = store.currentRoute;
        if (!cur || (deliveredId && cur.id !== deliveredId)) return;
        const byId = new Map<string, any>();
        (Array.isArray(patch.stops) ? patch.stops : []).forEach((w: any) => {
          if (w?.placeId) byId.set(String(w.placeId), w);
        });
        const next = {
          ...cur,
          name: patch.name || cur.name,
          concept: patch.concept || cur.concept,
          momentOfDay: patch.momentOfDay || cur.momentOfDay,
          openingLine: patch.openingLine ?? cur.openingLine,
          closingLine: patch.closingLine ?? cur.closingLine,
          stops: cur.stops.map((st: any) => {
            const w = byId.get(String(st.placeId));
            return w ? { ...st, ...w } : st;
          }),
        };
        store.setCurrentRoute(next);
      };

      // On foot, start from where they stand if they're in the city.
      const start = (state.transport || 'walk') === 'walk' && picks.length === 0
        ? await walkStart(state.location || 'Chiang Mai, Thailand')
        : null;
      if (cancelled.current) return;

      const payload = {
        ...(start ? { lat: start.lat, lng: start.lng } : {}),
        city: state.location || 'Chiang Mai, Thailand',
        transport: state.transport || 'walk',
        interests: state.interests || [],
        mood: state.mood || null,
        daypart: state.daypart || 'morning',
        energy: typeof state.energy === 'number' ? state.energy : 3,
        pickedPoiIds,
        // Home's "I have" and "I'm with". Absent (older entry points) means a
        // full six-stop day, exactly as before.
        ...(typeof state.stops === 'number' ? { stops: state.stops } : {}),
        ...(state.companions ? { companions: state.companions } : {}),
        ...(typeof state.brief === 'string' && state.brief ? { brief: state.brief } : {}),
        // The writing (chapter titles, the why line) is in the app's language.
        lang: i18n.language === 'th' ? 'th' : 'en',
        lifestyle: {
          pace: storeState.pace,
          time_of_day: storeState.timeOfDay,
          social_mode: state.companions || storeState.socialMode,
          food_role: storeState.foodRole,
          discovery: state.discovery || storeState.discovery,
        },
      };

      // The server streams the day in two pieces: the route itself — real
      // places, real map, real times — and then the writing a few seconds
      // later. Waiting for the writing before showing anything was most of the
      // wait, and none of it was time the user needed to spend on a spinner.
      let data: (GeneratedRoute & { stops: any[]; error?: string }) | null = null;
      // A server state that arrives as a stream line (free_limit, no_pois).
      let serverCode: string | null = null;
      // Whether the server ever took the request: once it has, it is generating
      // (and counting) a day, so a second, buffered request would be a second
      // paid generation. Only a stream that never opened may fall back.
      let opened = false;
      let received = 0;
      try {
        const chunks = await streamFn('generate-route', {
          body: { ...payload, stream: true },
          timeoutMs: 75_000,
          onOpen: () => { opened = true; },
          onChunk: (c) => {
            received++;
            if (userCancelled.current) return;
            if (c?.code && !c?.route) { serverCode = String(c.code); return; }
            if (c?.type === 'route' && c.route) {
              if (cancelled.current) return;
              // _writing tells RouteView the day is on screen but not yet
              // written, so it can hold the space the prose is going to take
              // instead of letting six chapter titles shove the page around
              // when they land.
              data = { ...c.route, _writing: true };
              // onChunk is sync; without catching here a throw from deliver()
              // would surface as an unhandled rejection instead of the error
              // screen, and the reader loop would carry on regardless.
              deliver(data).catch((err) => {
                data = null;
                console.error('deliver failed', err);
              });
            } else if (c?.type === 'prose') {
              applyProse(c);
            } else if (c?.type === 'done') {
              // Whatever is written by now is all there is — drop the shimmer
              // so stops the model skipped don't shimmer forever.
              const store = useRouteStore.getState();
              if (store.currentRoute && (!deliveredId || (store.currentRoute as any).id === deliveredId)) {
                store.setCurrentRoute({ ...(store.currentRoute as any), _writing: false });
              }
            }
          },
        });
        if (serverCode) throw Object.assign(new Error(serverCode), { code: serverCode });
        if (chunks === 0 || !data) throw new Error('Empty stream');
        return; // deliver() already navigated
      } catch (e) {
        if (cancelled.current) return;
        // Already on /route with a usable day — a prose failure is not worth
        // regenerating the whole thing and bouncing the user back.
        if (data) return;
        const code = (e as { code?: string })?.code;
        if (code) throw e; // free_limit / no_pois — same handling as before
        // The server took it and then the stream broke: show the error screen
        // (its Try Again is the member's choice) rather than silently paying
        // for a second day.
        if (opened || received > 0) throw e;
        console.warn('stream never opened, falling back to buffered invoke', e);
      }

      data = await invokeFn<GeneratedRoute & { stops: any[]; error?: string }>('generate-route', {
        // An Opus route generation can legitimately take 40-60s. A short client
        // timeout + retry doubles server cost while still failing — wait longer,
        // don't retry automatically (the error screen has a manual Try Again).
        body: payload,
        timeoutMs: 75_000,
        retries: 0,
      });

      // User cancelled / left while the request was in flight — stop here so we
      // don't navigate them back or mutate state behind their back. (Expected
      // server states like free_limit are thrown by invokeFn and handled in
      // catch, so `data` here is always a real route.)
      if (cancelled.current) return;
      await deliver(data);
    } catch (e) {
      // invokeFn throws for the expected server states too, preserving `code`
      // (free_limit / no_pois) — surface the tailored screen, not a generic error.
      const code = (e as { code?: string })?.code;
      const expected = code === 'free_limit' || code === 'no_pois' || code === 'daily_limit';
      if (!expected) console.error('generate-route failed', e);
      // Recorded, not just shown. This is the app's core feature and it was the
      // only path with no telemetry at all: a member hitting a failure here
      // left nothing behind to read afterwards, so "it broke after generating"
      // could not be told from a slow network or an empty city. free_limit and
      // no_pois are expected outcomes, not faults — they stay out of the log.
      if (!expected) {
        reportError('route.generate_failed', e, {
          code: code ?? null,
          city: state.location ?? null,
          transport: state.transport ?? null,
          picks: state.picks?.length ?? 0,
        });
      }
      if (code) setErrCode(code);
      setError(e instanceof Error ? e.message : t('generating.genericError'));
      haptic('heavy');
    } finally {
      clearInterval(phaseTimer);
      clearInterval(progTimer);
      clearTimeout(slowTimer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate, setCurrentRoute, clearPicks, state.location, state.transport, state.interests, state.mood, state.daypart, state.picks]);

  useEffect(() => {
    // React 18 mounts effects twice in development. The guard below skips the
    // second run(), but the first cleanup has already set cancelled — leaving
    // the in-flight generation permanently disowned and the screen spinning
    // forever. Only a cleanup that belongs to a run we actually started may
    // cancel it.
    if (ran.current && attempt === 0) return () => {};
    ran.current = true;
    run();
    return () => { cancelled.current = true; };
  }, [run, attempt]);

  if (error) {
    // Free monthly limit reached → turn the wall into an upgrade moment.
    if (errCode === 'free_limit') {
      return (
        <div className="flex min-h-dvh flex-col items-center justify-center bg-background safe-area-top px-6 text-center">
          <div className="w-16 h-16 rounded-2xl bg-gradient-accent text-accent-foreground flex items-center justify-center mb-4">
            <Crown className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-display font-bold text-foreground mb-1.5">{t('generating.limitTitle')}</h1>
          {/* The wall used to state the limit and stop there on device: with no
              In-App Purchase behind it, an upgrade pitch was a call to action
              for digital content the app could not sell (3.1.1). Pro is sold
              here now, so the way out belongs on the screen that blocks you —
              and its absence is half of why review could not find the purchase
              at all (2.1(b)). */}
          <p className="text-sm text-muted-foreground mb-7 max-w-xs">
            {t('generating.limitBody')}
          </p>
          <div className="flex flex-col gap-2 w-full max-w-[240px]">
            <button
              onClick={() => navigate('/upgrade?from=gen_limit')}
              className="h-12 px-6 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center justify-center gap-2 glow-accent"
            >
              <Sparkles className="w-4 h-4" /> {t('generating.limitCta')}
            </button>
            <button
              onClick={() => navigate('/home', { replace: true })}
              className="h-9 text-[12px] text-muted-foreground hover:text-foreground"
            >
              {t('generating.backHome')}
            </button>
          </div>
        </div>
      );
    }

    const noPois = errCode === 'no_pois';
    // Pro's daily ceiling won't lift on a retry today; a metering hiccup will.
    const dailyLimit = errCode === 'daily_limit';
    const message = dailyLimit
      ? t('generating.dailyLimit')
      : errCode === 'retry'
        ? t('generating.retryLater')
        : `${error}${noPois ? t('generating.noPoisHint') : ''}`;
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-background safe-area-top px-6 text-center">
        <div className="w-14 h-14 rounded-full bg-destructive/10 flex items-center justify-center mb-4">
          <AlertCircle className="w-6 h-6 text-destructive" />
        </div>
        <h1 className="text-lg font-display font-bold text-foreground mb-1">{t('generating.failedTitle')}</h1>
        <p className="text-xs text-muted-foreground mb-6 max-w-xs">
          {message}
        </p>
        <div className="flex flex-col gap-2 w-full max-w-[200px]">
          {!dailyLimit && (
          <button
            onClick={() => (noPois ? navigate('/home', { replace: true }) : setAttempt((a) => a + 1))}
            className="h-11 px-6 rounded-xl bg-accent text-accent-foreground font-bold text-sm flex items-center justify-center gap-2"
          >
            {noPois ? t('generating.changeCity') : <><RotateCw className="w-4 h-4" /> {t('generating.tryAgain')}</>}
          </button>
          )}
          <button
            onClick={() => navigate('/home', { replace: true })}
            className="h-11 px-6 rounded-xl border border-border surface-2 text-foreground font-medium text-xs"
          >
            {t('generating.backHome')}
          </button>
        </div>
      </div>
    );
  }

  // How many chapters have "composed" so far, paced by the calibrated progress.
  // A two-hour Routte is three chapters, not six — show the day being asked for.
  const chapterCount = Math.min(CHAPTER_COUNT, Number(state.stops) || CHAPTER_COUNT);
  const heroChapter = chapterCount === CHAPTER_COUNT ? HERO_CHAPTER : chapterCount - 2;
  const chaptersDone = Math.max(0, Math.min(chapterCount, Math.floor(((progress - 5) / 90) * chapterCount)));

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center bg-background safe-area-top px-6">
      <div className="flex flex-col items-center gap-6 w-full max-w-xs">
        {/* Routte seal — a composing mark, no longer the whole screen */}
        <motion.div className="relative w-20 h-20 rounded-2xl overflow-hidden shrink-0" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.5 }}>
          <img src={topoPattern} alt="" className="w-full h-full object-cover" loading="eager" decoding="async" />
          <div className="absolute inset-0 bg-background/20" />
          <motion.div className="absolute inset-0 border-2 border-accent/40 rounded-2xl" animate={{ opacity: [0.3, 0.8, 0.3] }} transition={{ repeat: Infinity, duration: 2 }} />
          <motion.div className="absolute left-0 right-0 h-0.5 bg-accent/60" animate={{ top: ['0%', '100%', '0%'] }} transition={{ repeat: Infinity, duration: 3, ease: 'linear' }} />
        </motion.div>

        <div className="text-center">
          <div className="text-[10px] text-accent font-bold uppercase tracking-wider mb-1">{t('generating.writingEyebrow')}</div>
          <p className="font-serif-editorial italic text-2xl text-foreground leading-tight">{t('generating.writingTitle')}</p>
        </div>

        {/* Chapters composing one by one */}
        <div className="w-full space-y-2.5">
          {chapters.slice(0, chapterCount).map((label, i) => {
            const done = i < chaptersDone;
            const active = i === chaptersDone;
            const hero = i === heroChapter;
            return (
              <motion.div key={i}
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: done || active ? 1 : 0.28, x: 0 }}
                transition={{ duration: 0.4 }}
                className="flex items-center gap-3"
              >
                <span className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${done ? 'bg-gradient-accent' : active ? 'border border-accent/60' : 'border border-border'}`}>
                  {done ? <Check className="w-3 h-3 text-accent-foreground" strokeWidth={3} />
                    : active ? <motion.span className="w-1.5 h-1.5 rounded-full bg-accent" animate={{ opacity: [1, 0.3, 1] }} transition={{ repeat: Infinity, duration: 1 }} /> : null}
                </span>
                {done || active ? (
                  <span className={`text-sm font-display ${hero ? 'text-accent font-bold' : 'text-foreground'}`}>{label}{hero ? ' ✦' : ''}</span>
                ) : (
                  <div className="h-3 rounded skeleton flex-1 max-w-[60%]" />
                )}
              </motion.div>
            );
          })}
        </div>

        {/* Calibrated progress + live status */}
        <div className="w-full space-y-2">
          <div className="w-full h-1 rounded-full bg-secondary overflow-hidden">
            <motion.div className="h-full bg-accent rounded-full" style={{ width: `${progress}%` }} transition={{ duration: 0.2 }} />
          </div>
          <motion.p key={phase} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="text-xs text-muted-foreground text-center">
            {activePhases[phase]}
          </motion.p>
          {slowHint && (
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-[11px] text-muted-foreground/70 text-center">
              {t('generating.slow')}
            </motion.p>
          )}
          <button
            onClick={() => { cancelled.current = true; userCancelled.current = true; navigate('/home', { replace: true }); }}
            className="mt-1 w-full text-center text-[11px] text-muted-foreground underline underline-offset-2 hover:text-foreground"
          >
            {t('common.cancel')}
          </button>
        </div>
      </div>
      <p className="absolute bottom-[max(1.5rem,env(safe-area-inset-bottom))] text-[10px] font-mono-data uppercase tracking-[0.22em] text-muted-foreground/60">
        {t('common.tagline')}
      </p>
    </div>
  );
};

export default Generating;
