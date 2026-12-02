/* eslint-disable react-refresh/only-export-components */
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import { matchPath } from 'react-router-dom';
import { HelmetProvider, type HelmetServerState } from 'react-helmet-async';
import { I18nextProvider } from 'react-i18next';
import en from '@/i18n/locales/en.json';
import th from '@/i18n/locales/th.json';
import { WEB_ROUTES, type Lang } from './routes';
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { preload, WebRoutes } from './pages';
import { WebLangContext } from '@/components/seo/PageMeta';

const LOCALES: Record<Lang, Record<string, unknown>> = { en, th };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const merge = (base: unknown, over: unknown): unknown => {
  if (!isObj(base) || !isObj(over)) return over ?? base;
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(over)) out[k] = merge(base[k], v);
  return out;
};

export interface Rendered { html: string; head: string; status: number; strings: Record<string, unknown>; routeId: string | null }

/**
 * Render one page. `path` is relative to the language prefix ('/privacy'); `base` is
 * the prefix ('/en') or '' for the 404 page. Returns the HTML, the head tags and the
 * subset of the locale this page actually used (so the browser downloads one language,
 * and only the groups the page needs).
 */
export async function render(lang: Lang, path: string, base: string): Promise<Rendered> {
  const hit = WEB_ROUTES.find((r) => matchPath({ path: r.path, end: true }, path));
  if (hit) await preload(hit.id);

  const used = new Set<string>();
  const i18n = i18next.createInstance();
  i18n.use(initReactI18next).use({
    type: 'postProcessor', name: 'track',
    process(value: string, key: string | string[]) {
      const k = Array.isArray(key) ? key[0] : key;
      if (typeof k === 'string') used.add(k.split('.')[0]);
      return value;
    },
  }).init({
    lng: lang,
    resources: { en: { translation: en }, th: { translation: th } },
    fallbackLng: 'en',
    supportedLngs: ['en', 'th'],
    interpolation: { escapeValue: false },
    initAsync: false,
    postProcess: ['track'],
  });

  const helmetContext: { helmet?: HelmetServerState } = {};
  const html = renderToString(
    <HelmetProvider context={helmetContext}>
      <I18nextProvider i18n={i18n}>
        <WebLangContext.Provider value={base ? { lang, langs: (hit?.langs ?? ['en']) as Lang[] } : null}>
          <StaticRouter basename={base} location={`${base}${path}`}>
            <WebRoutes />
          </StaticRouter>
        </WebLangContext.Provider>
      </I18nextProvider>
    </HelmetProvider>,
  );

  const h = helmetContext.helmet;
  const head = h ? [h.title, h.priority, h.meta, h.link, h.script].map((x) => x.toString()).join('\n    ') : '';
  const strings: Record<string, unknown> = {};
  for (const g of used) {
    const v = merge(LOCALES.en[g], LOCALES[lang][g]);
    if (v !== undefined) strings[g] = v;
  }
  return { html, head, status: hit ? 200 : 404, strings, routeId: hit?.id ?? null };
}

export { WEB_ROUTES };
export * from './routes';
