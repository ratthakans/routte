import { hydrateRoot } from 'react-dom/client';
import { BrowserRouter, matchPath } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { I18nextProvider } from 'react-i18next';
import '../index.css';
import './web.css';
import { WEB_ROUTES, type Lang } from './routes';
import { createWebI18n } from './i18nCore';
import { captureRef } from '@/lib/passRef';
import { preload, WebRoutes } from './pages';
import { WebLangContext } from '@/components/seo/PageMeta';

// Only the strings this page uses were inlined into the HTML (see prerender.mjs).
const lang = (document.documentElement.lang === 'th' ? 'th' : 'en') as Lang;
const base = document.body.dataset.base ?? '';
const raw = document.getElementById('__i18n')?.textContent;
const i18n = createWebI18n(lang, raw ? JSON.parse(raw) : {});

// A guest often lands on a page other than the pass (a hotel card pointing home): keep the partner code from any of them.
captureRef();

(async () => {
  const path = window.location.pathname.slice(base.length) || '/';
  const hit = WEB_ROUTES.find((r) => matchPath({ path: r.path, end: true }, path));
  if (hit) await preload(hit.id);
  const langs = (hit?.langs ?? ['en']) as Lang[];
  hydrateRoot(
    document.getElementById('root')!,
    <HelmetProvider>
      <I18nextProvider i18n={i18n}>
        <WebLangContext.Provider value={base ? { lang, langs } : null}>
          <BrowserRouter basename={base} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <WebRoutes />
          </BrowserRouter>
        </WebLangContext.Provider>
      </I18nextProvider>
    </HelmetProvider>,
  );
})();
