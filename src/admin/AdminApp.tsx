// Standalone admin back-office app — separate build/deploy from the mobile app.
// Uses HashRouter so it needs no server-side rewrite config on static hosting
// (Vercel just serves index.html; routing happens client-side via #/admin/...).
// Reuses the existing admin page components + the shared Supabase backend.
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HashRouter, Routes, Route, Navigate } from "react-router-dom";
import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { useAuthSession } from "@/hooks/useAuthSession";
import { supabase } from "@/integrations/supabase/client";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import RouteFallback from "@/components/RouteFallback";
import AdminShell from "@/components/AdminShell";

const Admin = lazy(() => import("@/pages/Admin"));
const AdminLogin = lazy(() => import("@/pages/AdminLogin"));
const AdminPoiStats = lazy(() => import("@/pages/AdminPoiStats"));
const AdminClaims = lazy(() => import("@/pages/AdminClaims"));
const AdminDeals = lazy(() => import("@/pages/AdminDeals"));
const AdminRedemptions = lazy(() => import("@/pages/AdminRedemptions"));
const AdminWebVitals = lazy(() => import("@/pages/AdminWebVitals"));
const AdminAnalytics = lazy(() => import("@/pages/AdminAnalytics"));
const AdminMarket = lazy(() => import("@/pages/AdminMarket"));
const AdminInbox = lazy(() => import("@/pages/AdminInbox"));
const AdminSupport = lazy(() => import("@/pages/AdminSupport"));
const AdminPayouts = lazy(() => import("@/pages/AdminPayouts"));
const AdminStories = lazy(() => import("@/pages/AdminStories"));
const AdminCurate = lazy(() => import("@/pages/AdminCurate"));
const AdminFirst300 = lazy(() => import("@/pages/AdminFirst300"));
const AdminLive = lazy(() => import("@/pages/AdminLive"));
const AdminEarlyAccess = lazy(() => import("@/pages/AdminEarlyAccess"));
const AdminLaunch = lazy(() => import("@/pages/AdminLaunch"));
const AdminLaunchControls = lazy(() => import("@/pages/AdminLaunchControls"));
const AdminPassRoutes = lazy(() => import("@/pages/AdminPassRoutes"));
const AdminPartners = lazy(() => import("@/pages/AdminPartners"));
const AdminPassOrders = lazy(() => import("@/pages/AdminPassOrders"));
const AdminPassPayouts = lazy(() => import("@/pages/AdminPassPayouts"));

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false, retry: 1, staleTime: 5 * 60 * 1000 } },
});

const Protected = ({ children }: { children: ReactNode }) => {
  const { session, loading } = useAuthSession();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  // A failed role check (network, expired token) is not the same as "not an
  // admin" — offer a retry instead of telling an admin they have no access.
  const [checkFailed, setCheckFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!session) { setIsAdmin(null); setCheckFailed(false); return; }
    let live = true;
    setCheckFailed(false);
    supabase.rpc('has_role', { _user_id: session.user.id, _role: 'admin' })
      .then(({ data, error }) => {
        if (!live) return;
        if (error) { setCheckFailed(true); return; }
        setIsAdmin(data === true);
      }, () => { if (live) setCheckFailed(true); });
    return () => { live = false; };
  }, [session, attempt]);

  if (!loading && !session) return <Navigate to="/admin/login" replace />;
  // (A failed re-check after a token refresh keeps an already-confirmed admin in.)
  if (session && checkFailed && isAdmin !== true) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-3 px-8 text-center">
        <p className="text-sm text-muted-foreground">Couldn't check admin access. Check your connection and try again.</p>
        <div className="flex gap-4">
          <button onClick={() => setAttempt((n) => n + 1)} className="text-xs font-semibold text-accent">Retry</button>
          <button onClick={() => supabase.auth.signOut()} className="text-xs font-semibold text-muted-foreground">Sign out</button>
        </div>
      </div>
    );
  }
  if (loading || (session && isAdmin === null)) return <div className="min-h-screen bg-background" />;
  if (!session) return <Navigate to="/admin/login" replace />;
  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-3 px-8 text-center">
        <p className="text-sm text-muted-foreground">Admin access only.</p>
        <button onClick={() => supabase.auth.signOut()} className="text-xs font-semibold text-accent">Sign out</button>
      </div>
    );
  }
  return <>{children}</>;
};

const AdminApp = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route path="/" element={<Navigate to="/admin" replace />} />
              <Route path="/admin/login" element={<AdminLogin />} />
              <Route path="/admin" element={<Protected><Admin /></Protected>} />
              <Route path="/admin/poi/:id" element={<Protected><AdminShell><AdminPoiStats /></AdminShell></Protected>} />
              <Route path="/admin/claims" element={<Protected><AdminShell><AdminClaims /></AdminShell></Protected>} />
              <Route path="/admin/deals" element={<Protected><AdminShell><AdminDeals /></AdminShell></Protected>} />
              <Route path="/admin/redemptions" element={<Protected><AdminShell><AdminRedemptions /></AdminShell></Protected>} />
              <Route path="/admin/web-vitals" element={<Protected><AdminShell><AdminWebVitals /></AdminShell></Protected>} />
              <Route path="/admin/analytics" element={<Protected><AdminShell><AdminAnalytics /></AdminShell></Protected>} />
              <Route path="/admin/market" element={<Protected><AdminShell><AdminMarket /></AdminShell></Protected>} />
              <Route path="/admin/inbox" element={<Protected><AdminShell><AdminInbox /></AdminShell></Protected>} />
              <Route path="/admin/payouts" element={<Protected><AdminShell><AdminPayouts /></AdminShell></Protected>} />
              <Route path="/admin/support" element={<Protected><AdminShell><AdminSupport /></AdminShell></Protected>} />
              <Route path="/admin/stories" element={<Protected><AdminShell><AdminStories /></AdminShell></Protected>} />
              <Route path="/admin/first-300" element={<Protected><AdminShell><AdminFirst300 /></AdminShell></Protected>} />
              <Route path="/admin/curate" element={<Protected><AdminShell><AdminCurate /></AdminShell></Protected>} />
              <Route path="/admin/live" element={<Protected><AdminShell><AdminLive /></AdminShell></Protected>} />
              <Route path="/admin/routte-100" element={<Protected><AdminShell><AdminEarlyAccess /></AdminShell></Protected>} />
              <Route path="/admin/launch" element={<Protected><AdminShell><AdminLaunch /></AdminShell></Protected>} />
              <Route path="/admin/launch-controls" element={<Protected><AdminShell><AdminLaunchControls /></AdminShell></Protected>} />
              <Route path="/admin/pass-routes" element={<Protected><AdminShell><AdminPassRoutes /></AdminShell></Protected>} />
              <Route path="/admin/partners" element={<Protected><AdminShell><AdminPartners /></AdminShell></Protected>} />
              <Route path="/admin/pass-orders" element={<Protected><AdminShell><AdminPassOrders /></AdminShell></Protected>} />
              <Route path="/admin/pass-payouts" element={<Protected><AdminShell><AdminPassPayouts /></AdminShell></Protected>} />
              <Route path="*" element={<Navigate to="/admin" replace />} />
            </Routes>
          </Suspense>
        </HashRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default AdminApp;
