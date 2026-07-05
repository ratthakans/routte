// Standalone merchant PWA — separate build/deploy from the mobile app and the
// admin. HashRouter so static hosting needs no rewrite rules. Reuses the shared
// Supabase backend + the Phase-1 redemption RPCs.
import { Toaster as Sonner } from '@/components/ui/sonner';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { lazy, Suspense, type ReactNode } from 'react';
import { useAuthSession } from '@/hooks/useAuthSession';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import RouteFallback from '@/components/RouteFallback';

const MerchantLogin = lazy(() => import('./MerchantLogin'));
const MerchantDashboard = lazy(() => import('./MerchantDashboard'));
const MerchantRegister = lazy(() => import('./MerchantRegister'));
const MerchantDeals = lazy(() => import('./MerchantDeals'));
const DealBuilder = lazy(() => import('./DealBuilder'));
const MerchantCommunity = lazy(() => import('./MerchantCommunity'));

const Protected = ({ children }: { children: ReactNode }) => {
  const { session, loading } = useAuthSession();
  if (loading) return <div className="min-h-screen bg-background" />;
  if (!session) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

const MerchantApp = () => (
  <ErrorBoundary>
    <Sonner />
    <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/login" element={<MerchantLogin />} />
          <Route path="/register" element={<Protected><MerchantRegister /></Protected>} />
          <Route path="/" element={<Protected><MerchantDashboard /></Protected>} />
          <Route path="/deals" element={<Protected><MerchantDeals /></Protected>} />
          <Route path="/deals/new" element={<Protected><DealBuilder /></Protected>} />
          <Route path="/community" element={<Protected><MerchantCommunity /></Protected>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </HashRouter>
  </ErrorBoundary>
);

export default MerchantApp;
