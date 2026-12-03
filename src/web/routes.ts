// The public (prerendered) site's route table. One place drives the router, the
// prerender step, the sitemap and the hreflang alternates, so a page can't be
// added to one and forgotten in another. Member-app paths are NOT here: they stay
// in the member SPA (src/App.tsx) and are listed in vercel.json's rewrites.
import type { ComponentType } from 'react';
import { AI_PRODUCT } from './flags';
import { PASS_SLUGS } from './pass/slugs';

export type Lang = 'th' | 'en';
export const LANGS: Lang[] = ['th', 'en'];

export interface WebRoute {
  id: string;
  /** react-router path, relative to the language prefix ('/' = /en/ and /th/). */
  path: string;
  /** Languages this page exists in. Pages whose copy is English-only list just 'en'. */
  langs: Lang[];
  /** In the sitemap and indexable. Pages that set their own noindex use false. */
  index: boolean;
  priority: number;
  changefreq: 'weekly' | 'monthly' | 'yearly';
  /** Concrete values for a `:param` path, e.g. the pass slugs. */
  params?: () => Record<string, string>[];
  load: () => Promise<{ default: ComponentType }>;
  /** Source file of the page, as Vite's manifest names it (used to modulepreload its chunk). */
  src: string;
}

const both: Lang[] = ['th', 'en'];
const en: Lang[] = ['en'];

export const WEB_ROUTES: WebRoute[] = [
  { id: 'home', path: '/', langs: both, index: true, priority: 1.0, changefreq: 'weekly', load: () => import('@/pages/Landing'), src: 'src/pages/Landing.tsx' },
  { id: 'launch', path: '/launch', langs: both, index: true, priority: 0.3, changefreq: 'yearly', load: () => import('@/pages/Launch'), src: 'src/pages/Launch.tsx' },
  { id: 'how-routte-chooses', path: '/how-routte-chooses', langs: both, index: AI_PRODUCT, priority: 0.7, changefreq: 'monthly', load: () => import('@/pages/legal/HowRoutteChooses'), src: 'src/pages/legal/HowRoutteChooses.tsx' },
  { id: 'support', path: '/support', langs: both, index: true, priority: 0.5, changefreq: 'monthly', load: () => import('@/pages/legal/Support'), src: 'src/pages/legal/Support.tsx' },
  { id: 'privacy', path: '/privacy', langs: both, index: true, priority: 0.4, changefreq: 'yearly', load: () => import('@/pages/legal/Privacy'), src: 'src/pages/legal/Privacy.tsx' },
  { id: 'terms', path: '/terms', langs: both, index: true, priority: 0.4, changefreq: 'yearly', load: () => import('@/pages/legal/Terms'), src: 'src/pages/legal/Terms.tsx' },
  { id: 'data', path: '/data', langs: en, index: false, priority: 0.1, changefreq: 'yearly', load: () => import('./DataPage'), src: 'src/web/DataPage.tsx' },
  { id: 'data-terms', path: '/data-terms', langs: en, index: false, priority: 0.1, changefreq: 'yearly', load: () => import('@/pages/legal/DataTerms'), src: 'src/pages/legal/DataTerms.tsx' },
  { id: 'seo-chiang-mai', path: '/chiang-mai-day-trip-ai', langs: en, index: AI_PRODUCT, priority: 0.6, changefreq: 'monthly', load: () => import('@/pages/seo/ChiangMaiDayTripAi'), src: 'src/pages/seo/ChiangMaiDayTripAi.tsx' },
  { id: 'seo-personalized', path: '/personalized-travel-itinerary', langs: en, index: AI_PRODUCT, priority: 0.6, changefreq: 'monthly', load: () => import('@/pages/seo/PersonalizedItinerary'), src: 'src/pages/seo/PersonalizedItinerary.tsx' },
  { id: 'seo-ai-planner', path: '/ai-trip-planner-thailand', langs: en, index: AI_PRODUCT, priority: 0.6, changefreq: 'monthly', load: () => import('@/pages/seo/AiTripPlannerThailand'), src: 'src/pages/seo/AiTripPlannerThailand.tsx' },
  { id: 'seo-bangkok', path: '/bangkok-itinerary-ai', langs: en, index: AI_PRODUCT, priority: 0.5, changefreq: 'monthly', load: () => import('@/pages/seo/BangkokItineraryAi'), src: 'src/pages/seo/BangkokItineraryAi.tsx' },
  { id: 'seo-lampang', path: '/lampang-things-to-do', langs: en, index: AI_PRODUCT, priority: 0.5, changefreq: 'monthly', load: () => import('@/pages/seo/LampangThingsToDo'), src: 'src/pages/seo/LampangThingsToDo.tsx' },
  // Route Pass sales page template. Prerendered from PASS_SLUGS until the slugs come from the backend.
  { id: 'pass', path: '/pass/:slug', langs: en, index: false, priority: 0.9, changefreq: 'weekly', params: () => PASS_SLUGS.map((slug) => ({ slug })), load: () => import('./pass/PassSalesPage'), src: 'src/web/pass/PassSalesPage.tsx' },
];

/** Paths that exist only on the member SPA and must keep working (vercel.json rewrites). */
export const fill = (path: string, params: Record<string, string> = {}) =>
  path.replace(/:(\w+)/g, (_, k) => params[k] ?? `:${k}`);

/** Every concrete (path, route) the site prerenders, before the language prefix. */
export const concretePaths = (r: WebRoute): string[] => (r.params ? r.params().map((p) => fill(r.path, p)) : [r.path]);
