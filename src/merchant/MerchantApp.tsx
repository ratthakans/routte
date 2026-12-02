// Standalone merchant PWA — separate build/deploy from the mobile app and the
// admin. HashRouter so static hosting needs no rewrite rules. Reuses the shared
// Supabase backend + the Phase-1 redemption RPCs.
import { Toaster as Sonner } from '@/components/ui/sonner';
import { Capacitor } from '@capacitor/core';
import { HashRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import ConnectionStrip from './ConnectionStrip';
import { useAuthSession } from '@/hooks/useAuthSession';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import RouteFallback from '@/components/RouteFallback';
import StatusBarScrim from '@/components/StatusBarScrim';

const MerchantLogin = lazy(() => import('./MerchantLogin'));
const MerchantReset = lazy(() => import('./MerchantReset'));
const MerchantDashboard = lazy(() => import('./MerchantDashboard'));
const MerchantRegister = lazy(() => import('./MerchantRegister'));
const MerchantDeals = lazy(() => import('./MerchantDeals'));
const DealBuilder = lazy(() => import('./DealBuilder'));
const MerchantInsights = lazy(() => import('./MerchantInsights'));
const MerchantMore = lazy(() => import('./MerchantMore'));
const MerchantPlace = lazy(() => import('./MerchantPlace'));
const MerchantUpdate = lazy(() => import('./MerchantUpdate'));
const MerchantPass = lazy(() => import('./MerchantPass'));
const BusinessLanding = lazy(() => import('./BusinessLanding'));

import MerchantAppWall, { isMerchantApp } from './MerchantAppWall';
import UpdateRequiredWall from '@/components/UpdateRequiredWall';
import { useMinVersionGate } from '@/hooks/useMinVersionGate';

// The working app is app-only (native shell or installed PWA) — a plain
// browser tab gets the install wall. Marketing, register and login stay on
// the open web so the acquisition funnel is friction-free.
const Protected = ({ children }: { children: ReactNode }) => {
  const { session, loading } = useAuthSession();
  if (loading) return <div className="min-h-screen bg-background" />;
  if (!session) return <Navigate to="/login" replace />;
  if (!isMerchantApp()) return <MerchantAppWall />;
  return <>{children}</>;
};

// Signed-in but NOT app-gated — registration is part of the acquisition
// funnel and must work in a normal browser tab.
const SignedIn = ({ children }: { children: ReactNode }) => {
  const { session, loading } = useAuthSession();
  if (loading) return <div className="min-h-screen bg-background" />;
  if (!session) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

// Public root: a marketing/pricing portal for logged-out businesses; the
// working dashboard once signed in (app-only, same rule as Protected).
// BusinessLanding is the partner.routte.to pitch — it belongs on the web only.
// In the native app a signed-out merchant goes straight to Login; the hero
// copy and pricing table read as a squeezed website, not an app.
const Root = () => {
  const { session, loading } = useAuthSession();
  if (loading) return <div className="min-h-screen bg-background" />;
  if (!session) {
    return Capacitor.isNativePlatform()
      ? <Navigate to="/login" replace />
      : <BusinessLanding />;
  }
  if (!isMerchantApp()) return <MerchantAppWall />;
  return <MerchantDashboard />;
};

// A password-reset link opens the app on '/' with a recovery session; send it
// to the reset screen instead of the dashboard.
const RecoveryRedirect = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  useEffect(() => {
    let flagged = false;
    try { flagged = sessionStorage.getItem('routte_recovery') === '1'; } catch { /* ignore */ }
    if (flagged && pathname !== '/reset') navigate('/reset', { replace: true });
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        try { sessionStorage.setItem('routte_recovery', '1'); } catch { /* ignore */ }
        navigate('/reset', { replace: true });
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [navigate]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
};

const MerchantApp = () => {
  // Gated at the root, above /login: a retired terminal build must be stopped
  // before staff can sign in and start taking money with it.
  const versionGate = useMinVersionGate('merchant');
  if (versionGate.blocked) {
    return (
      <UpdateRequiredWall
        message={versionGate.message}
        installedBuild={versionGate.installedBuild}
        requiredBuild={versionGate.requiredBuild}
      />
    );
  }

  return (
  <ErrorBoundary>
    <Sonner />
    <StatusBarScrim />
    <ConnectionStrip />
    <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <RecoveryRedirect />
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/login" element={<MerchantLogin />} />
          <Route path="/reset" element={<MerchantReset />} />
          <Route path="/register" element={<SignedIn><MerchantRegister /></SignedIn>} />
          <Route path="/" element={<Root />} />
          <Route path="/deals" element={<Protected><MerchantDeals /></Protected>} />
          <Route path="/deals/new" element={<Protected><DealBuilder /></Protected>} />
          <Route path="/insights" element={<Protected><MerchantInsights /></Protected>} />
          <Route path="/pass" element={<Protected><MerchantPass /></Protected>} />
          <Route path="/more" element={<Protected><MerchantMore /></Protected>} />
          <Route path="/place" element={<Protected><MerchantPlace /></Protected>} />
          <Route path="/update" element={<Protected><MerchantUpdate /></Protected>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </HashRouter>
  </ErrorBoundary>
  );
};

export default MerchantApp;
