import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation, matchPath } from "react-router-dom";
import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { Capacitor } from "@capacitor/core";
import AppOnlyWall from "@/components/AppOnlyWall";
import UpdateRequiredWall from "@/components/UpdateRequiredWall";
import { useMinVersionGate } from "@/hooks/useMinVersionGate";
import LaunchClosedWall from "@/components/LaunchClosedWall";
import { useMemberAccess } from "@/hooks/useMemberAccess";
import StatusBarScrim from "@/components/StatusBarScrim";
import { MotionConfig } from "framer-motion";
// App pages are lazy so routte.to's public pages don't download the whole app.
// In the app itself they are fetched right after the first paint (see
// preloadAppPages below), so moving between them stays instant.
const loadAuth = () => import("./pages/Auth");
const loadHome = () => import("./pages/Home");
const loadProfile = () => import("./pages/Profile");
const loadRouteView = () => import("./pages/RouteView");
const loadRouteMap = () => import("./pages/RouteMap");
const loadActiveTrip = () => import("./pages/ActiveTrip");
const loadEndTrip = () => import("./pages/EndTrip");
const loadExplore = () => import("./pages/Explore");
const Auth = lazy(loadAuth);
const Home = lazy(loadHome);
const Profile = lazy(loadProfile);
const RouteView = lazy(loadRouteView);
const RouteMap = lazy(loadRouteMap);
const ActiveTrip = lazy(loadActiveTrip);
const EndTrip = lazy(loadEndTrip);
const Explore = lazy(loadExplore);
const HOT_PAGES = [loadAuth, loadHome, loadProfile, loadRouteView, loadRouteMap, loadActiveTrip, loadEndTrip, loadExplore];
import { useRouteStore } from "./stores/useRouteStore";
import AppShell from "./components/AppShell";
import { useAuthSession } from "./hooks/useAuthSession";
import { ErrorBoundary } from "./components/ErrorBoundary";
import RouteFallback from "./components/RouteFallback";
import OfflineBanner from "./components/OfflineBanner";
import { PassportQRProvider } from "./components/PassportQRProvider";
import MapsStatusBanner from "./components/MapsStatusBanner";
import ScrollToTop from "./components/ScrollToTop";
import { useDbSync } from "./hooks/useDbSync";
import { useTasteProfileAutoRefresh } from "./hooks/useTasteProfile";
import { useDeepLinkAuth } from "./hooks/useDeepLinkAuth";
import { useSampleCatalogue } from "./hooks/useSampleCatalogue";
import { configureStatusBar } from "./lib/nativeUI";

const DbSyncBridge = () => { useDbSync(); useTasteProfileAutoRefresh(); return null; };
const DeepLinkBridge = () => {
  useDeepLinkAuth();
  useEffect(() => { configureStatusBar(); }, []);
  return null;
};

// Cold-path pages — kept lazy.
const Onboarding = lazy(() => import("./pages/Onboarding"));
const Preferences = lazy(() => import("./pages/Preferences"));
const Generating = lazy(() => import("./pages/Generating"));
const WalkMode = lazy(() => import("./pages/WalkMode"));
const Privacy = lazy(() => import("./pages/legal/Privacy"));
const Support = lazy(() => import("./pages/legal/Support"));
const HowRoutteChooses = lazy(() => import("./pages/legal/HowRoutteChooses"));
const Terms = lazy(() => import("./pages/legal/Terms"));
const DataTerms = lazy(() => import("./pages/legal/DataTerms"));
const Demo = lazy(() => import("./pages/Demo"));
const Landing = lazy(() => import("./pages/Landing"));
const PayReturn = lazy(() => import("./pages/PayReturn"));
const GlobalPayApproval = lazy(() => import("./components/GlobalPayApproval"));
const GlobalRedemptionWin = lazy(() => import("./components/GlobalRedemptionWin"));
const DataProduct = lazy(() => import("./pages/DataProduct"));
const Launch = lazy(() => import("./pages/Launch"));
const Passport = lazy(() => import("./pages/Passport"));
const Upgrade = lazy(() => import("./pages/Upgrade"));
// Admin back-office lives in a separate web app — not bundled in the mobile build.
const ClaimPoi = lazy(() => import("./pages/ClaimPoi"));
const SharedRoute = lazy(() => import("./pages/SharedRoute"));
const PassSales = lazy(() => import("./pages/pass/PassSales"));
const PassWallet = lazy(() => import("./pages/pass/PassWallet"));
const PerksMap = lazy(() => import("./pages/PerksMap"));
const NotFound = lazy(() => import("./pages/NotFound"));
// SEO landing pages — full-bleed, public, English-first
const PersonalizedItinerary = lazy(() => import("./pages/seo/PersonalizedItinerary"));
const AiTripPlannerThailand = lazy(() => import("./pages/seo/AiTripPlannerThailand"));
const BangkokItineraryAi = lazy(() => import("./pages/seo/BangkokItineraryAi"));
const ChiangMaiDayTripAi = lazy(() => import("./pages/seo/ChiangMaiDayTripAi"));
const LampangThingsToDo = lazy(() => import("./pages/seo/LampangThingsToDo"));

const SEO_PATHS = [
  '/personalized-travel-itinerary',
  '/ai-trip-planner-thailand',
  '/bangkok-itinerary-ai',
  '/chiang-mai-day-trip-ai',
  '/lampang-things-to-do',
];

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
      staleTime: 5 * 60 * 1000,
      gcTime: 30 * 60 * 1000,
    },
  },
});

// /generating is a takeover screen: it must not sit inside AppShell, where the
// shell's own min-h-dvh + the page's min-h-dvh stack into something taller than
// the viewport (making a "loading" screen scrollable) and the BottomNav renders
// over a step the user can't navigate away from anyway.
const FULL_BLEED = new Set(['/', '/pay-return', '/auth', '/auth/recovery', '/welcome', '/end-trip', '/onboarding', '/generating', '/active-trip', '/route', '/route-map', '/perks-map', '/concierge', '/walk', '/launch', '/privacy', '/terms', '/support', '/how-routte-chooses', '/demo', '/data', '/data-terms', ...SEO_PATHS]);
// /r/:id (public shared routes) is dynamic, so it can't live in the exact-match sets.
const isSharedRoutePath = (pathname: string) => pathname.startsWith('/r/');
// /pass/* is the Route Pass web product (sales page, wallet): public, full-width.
const isPassPath = (pathname: string) => pathname.startsWith('/pass/');
const isFullBleed = (pathname: string) => FULL_BLEED.has(pathname) || isSharedRoutePath(pathname) || isPassPath(pathname);

// Routte is app-only: on a web browser (not the native app) only the public
// marketing/legal pages are reachable — every in-app screen shows the download wall.
const WEB_OK = new Set(['/', '/welcome', '/privacy', '/terms', '/support', '/how-routte-chooses', '/demo', '/data', '/data-terms', '/pay-return', '/launch', '/chiang-mai-live', ...SEO_PATHS]);
const isWebOkPath = (pathname: string) => WEB_OK.has(pathname) || isSharedRoutePath(pathname) || isPassPath(pathname);

// Every in-app route (keep in step with <Routes> below). On the web these show
// the download wall; any path that is neither this nor WEB_OK is a real 404.
const APP_PATHS = new Set(['/auth', '/auth/recovery', '/onboarding', '/home', '/profile', '/passport', '/perks-map', '/communities', '/events', '/upgrade', '/preferences', '/concierge', '/walk', '/history', '/saved', '/explore', '/generating', '/route', '/route-map', '/active-trip', '/end-trip']);
const isAppPath = (pathname: string) => APP_PATHS.has(pathname) || !!matchPath('/claim/:id', pathname);
const isKnownPath = (pathname: string) => isAppPath(pathname) || isWebOkPath(pathname);

// Tester escape hatch: opening any link with `?preview` unlocks the full web app
// for that browser (stored so it survives later visits). The public still hits
// the wall; clear localStorage `routte_web_preview` to revoke.
const webPreviewUnlocked = (() => {
  try {
    if (new URLSearchParams(window.location.search).has('preview')) {
      localStorage.setItem('routte_web_preview', '1');
    }
    return localStorage.getItem('routte_web_preview') === '1';
  } catch { return false; }
})();
const isWebBrowser = !Capacitor.isNativePlatform() && !webPreviewUnlocked;

// In the app (native, or a web preview), fetch the hot pages once the first
// screen is up, so the lazy split costs nothing when moving between them.
const preloadAppPages = () => {
  const run = () => HOT_PAGES.forEach((load) => { load().catch(() => {}); });
  const ric = (window as any).requestIdleCallback as ((cb: () => void, o?: { timeout: number }) => void) | undefined;
  if (ric) ric(run, { timeout: 2000 }); else setTimeout(run, 300);
};

// The Maps health bar belongs to the app, never to routte.to's marketing,
// legal or launch pages — and off those pages the probe isn't run at all.
const AppMapsStatusBanner = () => {
  const { pathname } = useLocation();
  if (isWebBrowser || isWebOkPath(pathname) || !isAppPath(pathname)) return null;
  return <MapsStatusBanner />;
};

const Protected = ({ children, session, loading, redirectTo = '/auth' }: { children: ReactNode; session: any; loading: boolean; redirectTo?: string }) => {
  if (loading) return <div className="min-h-screen bg-background" />;
  if (!session) return <Navigate to={redirectTo} replace />;
  return <>{children}</>;
};

// How long Home waits on the profile read before deciding "new member".
const PROFILE_WAIT_MS = 5000;

const HomeGate = () => {
  const done = useRouteStore((s) => s.hasCompletedOnboarding);
  const profileLoaded = useRouteStore((s) => s.profileLoaded);
  // Sign-out clears the onboarding flag with everything else, so a returning
  // member arrives here with `done` false until their profile row is read. Wait
  // for that answer rather than sending someone who onboarded months ago back
  // through it — but not forever: offline, the read never comes back.
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => {
    if (done || profileLoaded) return;
    const id = setTimeout(() => setGaveUp(true), PROFILE_WAIT_MS);
    return () => clearTimeout(id);
  }, [done, profileLoaded]);
  if (done) return <Home />;
  if (!profileLoaded && !gaveUp) return <RouteFallback />;
  return <Navigate to="/onboarding" replace />;
};

const ShellSwitch = () => {
  const { pathname } = useLocation();
  const { session, loading } = useAuthSession();
  const versionGate = useMinVersionGate('member');
  const access = useMemberAccess(session?.user?.id ?? null);
  const fullBleed = isFullBleed(pathname);

  // Register for push once signed in — only if the member already allowed it;
  // the question itself is asked at trip start or card save (see lib/push).
  useEffect(() => {
    if (session) import('./lib/push').then((m) => m.initPush());
  }, [session]);

  // Chiang Mai opens on the labelled sample catalogue while it is on.
  useSampleCatalogue(session?.user?.id ?? null);

  useEffect(() => { if (!isWebBrowser) preloadAppPages(); }, []);

  // A path that isn't a route at all renders NotFound on its own — not the
  // download wall, and not inside the app shell.
  const known = isKnownPath(pathname);

  // Block the app experience in a web browser — app only.
  // NOTE: must come AFTER every hook — an early return above a hook makes the
  // hook count differ between public and walled paths and crashes React with
  // "Rendered fewer hooks than expected" when a web visitor navigates across
  // the boundary (e.g. landing → /auth).
  if (isWebBrowser && isAppPath(pathname)) return <AppOnlyWall />;

  // Retired build — same placement rule as the wall above: after every hook.
  if (versionGate.blocked) {
    return (
      <UpdateRequiredWall
        message={versionGate.message}
        installedBuild={versionGate.installedBuild}
        requiredBuild={versionGate.requiredBuild}
      />
    );
  }

  // Pre-launch: signed in but not on the list. Only inside the app — the
  // marketing site, legal pages and sign-in stay reachable.
  if (session && access.ready && !access.open && isAppPath(pathname)) {
    return <LaunchClosedWall title={access.title} message={access.message} />;
  }

  const guard = (el: ReactNode) => (
    <Protected session={session} loading={loading}>{el}</Protected>
  );

  const routes = (
    <>
    {/* Scan-to-pay approval can arrive on any screen — mount the listener globally
        (not just on Passport) so a merchant charge always surfaces for approval. */}
    {session && <Suspense fallback={null}><GlobalPayApproval /></Suspense>}
    {/* Same reason as the line above: a merchant can confirm a perk while the
        member is on any screen at all, and since the QR became reachable from
        every one of them, Passport is the least likely place they are. */}
    {session && <Suspense fallback={null}><GlobalRedemptionWin /></Suspense>}
    <ErrorBoundary resetKey={pathname}>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          {/* Landing is the routte.to marketing page — never the app's first screen.
              In the native app a signed-out user goes straight to Auth; showing
              the site's pricing/"download the app" pitch inside the app reads as
              a web page, not an app. */}
          <Route
            path="/"
            element={
              session ? <Navigate to="/home" replace />
              : Capacitor.isNativePlatform() ? <Navigate to="/auth" replace />
              : <Landing />
            }
          />
          <Route path="/welcome" element={<Navigate to="/" replace />} />
          <Route path="/auth" element={<Auth />} />
          {/* Where a password-reset link lands. Same screen — the path is how
              it knows to offer a new password instead of signing the member
              straight into /home. */}
          <Route path="/auth/recovery" element={<Auth />} />
          {/* Stripe Checkout return target — web-safe, no session needed. */}
          <Route path="/pay-return" element={<PayReturn />} />
          <Route path="/onboarding" element={guard(<Onboarding />)} />
          <Route path="/home" element={guard(<HomeGate />)} />
          <Route path="/profile" element={guard(<Profile />)} />
          <Route path="/passport" element={guard(<Passport />)} />
          <Route path="/perks-map" element={guard(<PerksMap />)} />
          {/* Communities and Events were removed to keep the app to one job.
              The paths stay as redirects so old push notifications, shared
              links and the Stripe ticket return URL don't hit a 404. */}
          <Route path="/communities" element={<Navigate to="/home" replace />} />
          <Route path="/events" element={<Navigate to="/home" replace />} />
          <Route path="/upgrade" element={guard(<Upgrade />)} />
          <Route path="/preferences" element={guard(<Preferences />)} />
          {/* The chat was folded into Home's "in your own words", which makes a Routte. */}
          <Route path="/concierge" element={<Navigate to="/home" replace />} />
          <Route path="/walk" element={guard(<WalkMode />)} />
          <Route path="/history" element={<Navigate to="/profile" replace />} />
          <Route path="/saved" element={<Navigate to="/profile" replace />} />
          <Route path="/explore" element={guard(<Explore />)} />
          <Route path="/claim/:id" element={guard(<ClaimPoi />)} />
          <Route path="/generating" element={guard(<Generating />)} />
          <Route path="/route" element={guard(<RouteView />)} />
          <Route path="/route-map" element={guard(<RouteMap />)} />
          <Route path="/active-trip" element={guard(<ActiveTrip />)} />
          <Route path="/end-trip" element={guard(<EndTrip />)} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/support" element={<Support />} />
          <Route path="/how-routte-chooses" element={<HowRoutteChooses />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/demo" element={<Demo />} />
          <Route path="/r/:id" element={<SharedRoute />} />
          <Route path="/pass/w/:token" element={<PassWallet />} />
          <Route path="/pass/:slug" element={<PassSales />} />
          <Route path="/data" element={<DataProduct />} />
          <Route path="/launch" element={<Launch />} />
          {/* The earlier launch-night draft; invitations go to /launch now. */}
          <Route path="/chiang-mai-live" element={<Navigate to="/launch" replace />} />
          <Route path="/data-terms" element={<DataTerms />} />
          <Route path="/personalized-travel-itinerary" element={<PersonalizedItinerary />} />
          <Route path="/ai-trip-planner-thailand" element={<AiTripPlannerThailand />} />
          <Route path="/bangkok-itinerary-ai" element={<BangkokItineraryAi />} />
          <Route path="/chiang-mai-day-trip-ai" element={<ChiangMaiDayTripAi />} />
          <Route path="/lampang-things-to-do" element={<LampangThingsToDo />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
    </>
  );

  // App-first presentation on the web: full-bleed *app* screens (auth, onboarding,
  // route, trip, concierge…) render in the same centered ~480px column as the
  // shell, so the browser looks like the app. Public marketing/legal pages
  // (the WEB_OK set: landing, privacy, terms, data…) stay full-width.
  if (!known) return routes;
  if (fullBleed) {
    return WEB_OK.has(pathname) || isPassPath(pathname)
      ? routes
      : <div className="relative mx-auto w-full max-w-[480px] min-h-dvh bg-background overflow-x-hidden">{routes}</div>;
  }
  return <AppShell>{routes}</AppShell>;
};

const App = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <TooltipProvider>
          {/* One toaster, not two. shadcn's <Toaster/> was mounted beside
              Sonner with nothing in the app calling useToast() — a dead
              fixed layer at z-100, the highest in the member app. */}
          <Sonner />
          <StatusBarScrim />
          <OfflineBanner />
          <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            {/* Inside the router so triggers can live on any screen, and above
                ShellSwitch so the full-bleed trip screens — which carry no
                bottom nav — can raise the QR too. */}
            <PassportQRProvider>
              <AppMapsStatusBanner />
              <ScrollToTop />
              <DbSyncBridge />
              <DeepLinkBridge />
              <ShellSwitch />
            </PassportQRProvider>
          </BrowserRouter>
        </TooltipProvider>
      </MotionConfig>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
