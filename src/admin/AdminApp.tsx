// Standalone admin back-office app — separate build/deploy from the mobile app.
// Uses HashRouter so it needs no server-side rewrite config on static hosting
// (Vercel just serves index.html; routing happens client-side via #/admin/...).
// Reuses the existing admin page components + the shared Supabase backend.
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HashRouter, Routes, Route, Navigate } from "react-router-dom";
import { lazy, Suspense, type ReactNode } from "react";
import { useAuthSession } from "@/hooks/useAuthSession";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import RouteFallback from "@/components/RouteFallback";

const Admin = lazy(() => import("@/pages/Admin"));
const AdminLogin = lazy(() => import("@/pages/AdminLogin"));
const AdminPoiStats = lazy(() => import("@/pages/AdminPoiStats"));
const AdminClaims = lazy(() => import("@/pages/AdminClaims"));
const AdminDeals = lazy(() => import("@/pages/AdminDeals"));
const AdminRedemptions = lazy(() => import("@/pages/AdminRedemptions"));
const AdminWebVitals = lazy(() => import("@/pages/AdminWebVitals"));
const AdminAnalytics = lazy(() => import("@/pages/AdminAnalytics"));

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false, retry: 1, staleTime: 5 * 60 * 1000 } },
});

const Protected = ({ children }: { children: ReactNode }) => {
  const { session, loading } = useAuthSession();
  if (loading) return <div className="min-h-screen bg-background" />;
  if (!session) return <Navigate to="/admin/login" replace />;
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
              <Route path="/admin/poi/:id" element={<Protected><AdminPoiStats /></Protected>} />
              <Route path="/admin/claims" element={<Protected><AdminClaims /></Protected>} />
              <Route path="/admin/deals" element={<Protected><AdminDeals /></Protected>} />
              <Route path="/admin/redemptions" element={<Protected><AdminRedemptions /></Protected>} />
              <Route path="/admin/web-vitals" element={<Protected><AdminWebVitals /></Protected>} />
              <Route path="/admin/analytics" element={<Protected><AdminAnalytics /></Protected>} />
              <Route path="*" element={<Navigate to="/admin" replace />} />
            </Routes>
          </Suspense>
        </HashRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default AdminApp;
