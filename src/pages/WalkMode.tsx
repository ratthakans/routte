import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Navigation, Footprints, RotateCw, MapPinOff, Crown, Play } from 'lucide-react';
import { useRouteStore, autoDaypart } from '@/stores/useRouteStore';
import { streamFn } from '@/lib/invokeFn';
import { distanceMeters, etaMinutes } from '@/lib/geo';
import { parseDistanceMeters } from '@/lib/distanceFormat';
import { navigateTo } from '@/lib/openMaps';
import { stopImage } from '@/lib/stopVisual';
import { logPoiInteraction } from '@/lib/interactions';
import { track, reportError } from '@/lib/analytics';
import { haptic } from '@/lib/haptic';
import LiveChips from '@/components/LiveChips';
import { categoryLabel } from '@/lib/labels';
import { realLocation } from '@/lib/cities';
import WhyLine from '@/components/WhyLine';
import RadarScan from '@/components/RadarScan';
import WalkFreeBadge from '@/components/WalkFreeBadge';
import { isWalkFree, isWalkPaywallCode } from '@/lib/walkAccess';
import { getTierInfo } from '@/lib/passport';
import { supabase } from '@/integrations/supabase/client';
import type { GeneratedRoute, RouteStop } from '@/data/mockData';

type Here = { lat: number; lng: number };
type Phase = 'locating' | 'no_location' | 'loading' | 'ready' | 'error' | 'free_limit' | 'daily_limit';

/**
 * After the free window, is this member Pro? Unknown (signed out, offline)
 * counts as "let the server decide" — generate-route enforces the same rule.
 */
const proOrUnknown = async (): Promise<boolean> => {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return true;
    return (await getTierInfo(user.id)).tier === 'pro';
  } catch {
    return true;
  }
};

const nowHHMM = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/**
 * Walk Mode — "60 minutes around you". Not a second product: the same engine,
 * asked a smaller question (on foot, from here, starting now, about an hour).
 *
 * It keeps its own state instead of writing the route store, because it is
 * often opened in the middle of a Routte (Start → Walk Mode, or a detour from
 * the active trip) and must not overwrite the day that is still in progress.
 * Only "Walk this" makes it the current Routte, and only when asked.
 */
const WalkMode = () => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state || {}) as { lat?: number; lng?: number; fromTrip?: boolean };
  const { lastLocation, interests, mood, energy, socialMode, pace, timeOfDay, foodRole, discovery, setCurrentRoute } = useRouteStore();

  const [here, setHere] = useState<Here | null>(
    typeof from.lat === 'number' && typeof from.lng === 'number' ? { lat: from.lat, lng: from.lng } : null,
  );
  const [phase, setPhase] = useState<Phase>(here ? 'loading' : 'locating');
  const [route, setRoute] = useState<(GeneratedRoute & { _writing?: boolean }) | null>(null);
  const runId = useRef(0);
  // What the engine is actually doing, stepped while it works — each line is
  // a real stage of a Walk Mode request, not a loading joke.
  const [scanStep, setScanStep] = useState(0);
  useEffect(() => {
    if (phase !== 'loading') { setScanStep(0); return; }
    const id = setInterval(() => setScanStep((n) => Math.min(n + 1, 3)), 2600);
    return () => clearInterval(id);
  }, [phase]);

  // Where am I? A trip hands its position over; otherwise ask the device.
  useEffect(() => {
    if (here) return;
    track('walk_mode_opened', { from: from.fromTrip ? 'trip' : 'home' });
    if (!('geolocation' in navigator)) { setPhase('no_location'); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => { setHere({ lat: pos.coords.latitude, lng: pos.coords.longitude }); setPhase('loading'); },
      () => setPhase('no_location'),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const generate = useCallback(async (pos: Here) => {
    const id = ++runId.current;
    setPhase('loading');
    setRoute(null);
    let got: any = null;
    // Free for everyone until 31 Jan 2027; after that Walk Mode is Pro.
    if (!isWalkFree() && !(await proOrUnknown())) {
      if (id === runId.current) setPhase('free_limit');
      return;
    }
    if (id !== runId.current) return;
    try {
      const chunks = await streamFn('generate-route', {
        timeoutMs: 75_000,
        body: {
          stream: true,
          walk: true,
          transport: 'walk',
          lat: pos.lat,
          lng: pos.lng,
          // Walk Mode sends someone out of the door right now, so it is always
          // the real city — never the sample catalogue, whose places don't exist.
          city: realLocation(lastLocation),
          stops: 4,
          startTime: nowHHMM(),
          daypart: autoDaypart(),
          interests,
          mood,
          energy,
          companions: socialMode,
          lang: i18n.language === 'th' ? 'th' : 'en',
          lifestyle: { pace, time_of_day: timeOfDay, social_mode: socialMode, food_role: foodRole, discovery },
        },
        onChunk: (c) => {
          if (id !== runId.current) return;
          if (isWalkPaywallCode(c?.code)) { setPhase('free_limit'); return; }
          // Pro's daily ceiling: not an error, and not a reason to sell Pro.
          if (c?.code === 'daily_limit') { setPhase('daily_limit'); return; }
          if (c?.type === 'route' && c.route) {
            got = { ...c.route, _writing: true };
            setRoute(got);
            setPhase('ready');
            (c.route.stops || []).forEach((s: RouteStop) => { void logPoiInteraction(s, 'shown', c.route.city); });
          } else if (c?.type === 'prose') {
            setRoute((cur) => {
              if (!cur) return cur;
              const byId = new Map<string, any>((c.stops || []).map((w: any) => [String(w.placeId), w]));
              return { ...cur, stops: cur.stops.map((s) => (byId.has(String(s.placeId)) ? { ...s, ...byId.get(String(s.placeId)) } : s)) };
            });
          } else if (c?.type === 'done') {
            setRoute((cur) => (cur ? { ...cur, _writing: false } : cur));
          }
        },
      });
      if (id !== runId.current) return;
      if (chunks === 0 || !got) {
        setPhase((p) => (p === 'free_limit' || p === 'daily_limit' ? p : 'error'));
        return;
      }
      track('walk_mode_generated', { stops: got.stops?.length ?? 0 });
      haptic('success');
    } catch (e) {
      if (id !== runId.current) return;
      const code = (e as { code?: string })?.code;
      if (isWalkPaywallCode(code)) { setPhase('free_limit'); return; }
      if (code === 'daily_limit') { setPhase('daily_limit'); return; }
      reportError('walk.generate_failed', e, { code: code ?? null });
      setPhase('error');
    }
  }, [lastLocation, interests, mood, energy, socialMode, pace, timeOfDay, foodRole, discovery, i18n.language]);

  // Once per position. `generate` changes identity whenever a profile value
  // it reads refreshes (the background sync lands after this page opens), and
  // keying the effect on it fired six requests per open — enough to trip the
  // per-user rate limit and show the error screen. The refresh button calls
  // generate() directly.
  const generateRef = useRef(generate);
  generateRef.current = generate;
  useEffect(() => { if (here) generateRef.current(here); }, [here]);

  // Minutes on foot to each stop: from where you stand to the first, then leg by leg.
  const walkMins = (s: RouteStop, i: number): number | null => {
    if (i === 0) {
      if (!here || typeof s.lat !== 'number' || typeof s.lng !== 'number') return null;
      return etaMinutes(distanceMeters(here, { lat: s.lat, lng: s.lng }), 'walk');
    }
    const m = parseDistanceMeters(s.distance);
    return m > 0 ? etaMinutes(m, 'walk') : null;
  };

  const walkThis = () => {
    if (!route) return;
    const r = { ...route, transport: 'walk' as const, _writing: false };
    setCurrentRoute(r as GeneratedRoute);
    r.stops.forEach((s) => { void logPoiInteraction(s, 'routed', r.city); });
    track('trip_started', { mode: 'walk', stops: r.stops.length, from: 'walk_mode' });
    navigate('/active-trip');
  };

  const writing = route?._writing === true;
  const totalMin = route
    ? route.stops.reduce((acc, s, i) => acc + (walkMins(s, i) ?? 0) + (s.dwellMinutes ?? 0), 0)
    : 0;

  return (
    <div className="min-h-dvh bg-background pb-32">
      <div className="w-full max-w-xl mx-auto px-5">
        <header className="flex items-center gap-2 pt-[max(1rem,env(safe-area-inset-top))]">
          <button
            onClick={() => (from.fromTrip ? navigate('/active-trip') : navigate(-1))}
            aria-label={t('common.back')}
            className="w-9 h-9 -ml-1.5 rounded-full flex items-center justify-center hover:bg-secondary/60"
          >
            <ArrowLeft className="w-5 h-5 text-foreground" />
          </button>
          <div className="flex-1 min-w-0">
            <p className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-accent flex items-center gap-2">{t('walk.title')} <WalkFreeBadge /></p>
            <h1 className="text-xl font-display font-bold text-foreground leading-tight">{t('walk.heading')}</h1>
          </div>
          {phase === 'ready' && here && (
            <button
              onClick={() => generate(here)}
              aria-label={t('walk.another')}
              className="w-9 h-9 rounded-full border border-border surface-2 flex items-center justify-center hover:border-accent/40"
            >
              <RotateCw className="w-4 h-4 text-muted-foreground" />
            </button>
          )}
        </header>

        {(phase === 'locating' || phase === 'loading') && (
          <div className="mt-8 flex flex-col items-center text-center">
            <RadarScan here={here} stops={[]} scanning />
            <p className="mt-6 text-sm text-foreground font-semibold min-h-[1.25rem]" aria-live="polite">
              {phase === 'locating' ? t('walk.locating') : t(`walk.scanStep.${scanStep}`)}
            </p>
            <p className="mt-1 text-[12px] text-muted-foreground max-w-xs">{t('walk.lookingSub')}</p>
          </div>
        )}

        {phase === 'no_location' && (
          <div className="mt-16 flex flex-col items-center text-center">
            <MapPinOff className="w-9 h-9 text-muted-foreground" />
            <p className="mt-3 text-sm text-foreground font-semibold">{t('walk.noLocation')}</p>
            <p className="mt-1 text-[12px] text-muted-foreground max-w-xs">{t('walk.noLocationSub')}</p>
            <button onClick={() => navigate('/home')} className="mt-5 px-5 h-11 rounded-xl border border-border surface-2 text-sm font-bold text-foreground">
              {t('walk.backHome')}
            </button>
          </div>
        )}

        {phase === 'error' && (
          <div className="mt-16 flex flex-col items-center text-center">
            <p className="text-sm text-foreground font-semibold">{t('walk.error')}</p>
            <button
              onClick={() => here && generate(here)}
              className="mt-4 px-5 h-11 rounded-xl bg-gradient-accent text-accent-foreground text-sm font-bold inline-flex items-center gap-2"
            >
              <RotateCw className="w-4 h-4" /> {t('walk.retry')}
            </button>
          </div>
        )}

        {phase === 'daily_limit' && (
          <div className="mt-16 flex flex-col items-center text-center">
            <p className="text-sm text-foreground font-semibold">{t('walk.dailyLimit')}</p>
            <p className="mt-1 text-[12px] text-muted-foreground max-w-xs">{t('walk.dailyLimitSub')}</p>
            <button onClick={() => navigate('/home')} className="mt-5 px-5 h-11 rounded-xl border border-border surface-2 text-sm font-bold text-foreground">
              {t('walk.backHome')}
            </button>
          </div>
        )}

        {phase === 'free_limit' && (
          <div className="mt-16 flex flex-col items-center text-center">
            <div className="w-14 h-14 rounded-2xl bg-gradient-accent text-accent-foreground flex items-center justify-center"><Crown className="w-6 h-6" /></div>
            {/* While Walk Mode is free this is the monthly allowance running
                out; after 31 Jan it is Walk Mode itself being Pro. */}
            <p className="mt-4 text-sm text-foreground font-semibold">{isWalkFree() ? t('walk.freeLimit') : t('walk.proOnly')}</p>
            <p className="mt-1 text-[12px] text-muted-foreground max-w-xs">{isWalkFree() ? t('walk.freeLimitSub') : t('walk.proOnlySub')}</p>
            <button onClick={() => navigate('/upgrade?from=walk')} className="mt-5 px-5 h-11 rounded-xl bg-gradient-accent text-accent-foreground text-sm font-bold">
              {t('walk.seePro')}
            </button>
          </div>
        )}

        {phase === 'ready' && route && (
          <>
            <div className="mt-4">
              <RadarScan
                here={here}
                stops={route.stops}
                scanning={false}
                onPick={(i) => document.getElementById(`walk-stop-${i}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
              />
            </div>
            <p className="mt-3 text-center text-[12px] text-muted-foreground">
              {t('walk.summary', { count: route.stops.length, min: Math.max(totalMin, 30) })}
            </p>

            <ol className="mt-5">
              {route.stops.map((s, i) => {
                const mins = walkMins(s, i);
                return (
                  <li key={s.id || i} id={`walk-stop-${i}`}>
                    <div className="flex items-center gap-2 pl-3 py-2 text-[11px] font-mono-data text-muted-foreground">
                      <span className="w-px h-5 bg-border" />
                      <Footprints className="w-3.5 h-3.5 text-accent" />
                      {mins != null ? t('walk.minWalk', { min: mins }) : t('walk.shortWalk')}
                    </div>
                    <button
                      onClick={() => navigateTo({ lat: s.lat, lng: s.lng, label: s.name })}
                      className="w-full text-left rounded-2xl border border-border bg-card overflow-hidden hover:border-accent/40 transition-colors"
                    >
                      <div className="flex">
                        <img src={stopImage(s)} alt="" className="w-20 h-20 object-cover shrink-0" loading="lazy" decoding="async" />
                        <div className="flex-1 min-w-0 p-3">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground">{categoryLabel(s.category)}</span>
                            <LiveChips live={s.live} />
                          </div>
                          <h3 className="font-display font-semibold text-foreground text-[15px] leading-tight truncate mt-0.5">{s.name}</h3>
                          {s.dwellMinutes ? <p className="text-[11px] text-muted-foreground mt-0.5">{t('walk.stay', { min: s.dwellMinutes })}</p> : null}
                        </div>
                        <span className="self-center pr-3 text-accent"><Navigation className="w-4 h-4" /></span>
                      </div>
                      <WhyLine why={s.why} writing={writing} className="mx-3 mt-3 mb-3" />
                    </button>
                  </li>
                );
              })}
            </ol>
          </>
        )}
      </div>

      {phase === 'ready' && route && (
        <div className="fixed bottom-0 inset-x-0 z-20 px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-background via-background/95 to-transparent">
          <div className="max-w-[440px] mx-auto flex gap-2">
            {from.fromTrip && (
              <button
                onClick={() => navigate('/active-trip')}
                className="flex-1 h-14 rounded-2xl border border-border surface-2 text-foreground font-display font-bold text-sm"
              >
                {t('walk.backToTrip')}
              </button>
            )}
            {!from.fromTrip && (
              <button
                onClick={walkThis}
                className="flex-1 h-14 rounded-2xl bg-gradient-accent text-accent-foreground font-display font-bold text-sm inline-flex items-center justify-center gap-2 shadow-lg shadow-accent/25"
              >
                <Play className="w-4 h-4 fill-current" /> {t('walk.start')}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default WalkMode;
