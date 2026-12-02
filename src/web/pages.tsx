/* eslint-disable react-refresh/only-export-components */
import { Suspense } from 'react';
import type { ComponentType } from 'react';
import { Route, Routes } from 'react-router-dom';
import { WEB_ROUTES } from './routes';
import NotFound from '@/pages/NotFound';

// Route modules are loaded on demand, but the one being rendered is loaded BEFORE
// rendering (prerender) or hydrating (browser), so React never suspends on it and
// the first client render matches the server HTML.
const loaded = new Map<string, ComponentType>();

export async function preload(id: string) {
  if (loaded.has(id)) return;
  const route = WEB_ROUTES.find((r) => r.id === id);
  if (route) loaded.set(id, (await route.load()).default);
}

const Page = ({ id }: { id: string }) => {
  const C = loaded.get(id);
  if (C) return <C />;
  throw preload(id); // client-side navigation to a page not loaded yet: Suspense waits
};

export const WebRoutes = () => (
  <Suspense fallback={null}>
    <Routes>
      {WEB_ROUTES.map((r) => <Route key={r.id} path={r.path} element={<Page id={r.id} />} />)}
      <Route path="*" element={<NotFound />} />
    </Routes>
  </Suspense>
);
