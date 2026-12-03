// The public site's route table: one place for the pages, their languages and the sitemap.
// (Ported from the Vite site's src/web/routes.ts. Each entry has a folder under src/app/[lang].)
import { APP_LIVE } from './flags';

export type Lang = 'th' | 'en' | 'zh';
export const LANGS: Lang[] = ['th', 'en'];

export interface WebRoute {
  id: string;
  /** Path below the language prefix ('' = the home page). */
  path: string;
  langs: Lang[];
  /** In the sitemap (and not noindex). */
  index: boolean;
  priority: number;
  changefreq: 'weekly' | 'monthly' | 'yearly';
}

const both: Lang[] = ['th', 'en'];
const en: Lang[] = ['en'];
const withZh: Lang[] = ['th', 'en', 'zh']; // the Route Pass pages

export const WEB_ROUTES: WebRoute[] = [
  { id: 'home', path: '', langs: both, index: true, priority: 1.0, changefreq: 'weekly' },
  { id: 'app', path: '/app', langs: both, index: APP_LIVE, priority: 0.8, changefreq: 'monthly' },
  { id: 'launch', path: '/launch', langs: both, index: false, priority: 0.3, changefreq: 'yearly' },
  { id: 'how-routte-chooses', path: '/how-routte-chooses', langs: both, index: false, priority: 0.7, changefreq: 'monthly' },
  { id: 'support', path: '/support', langs: both, index: true, priority: 0.5, changefreq: 'monthly' },
  { id: 'privacy', path: '/privacy', langs: both, index: true, priority: 0.4, changefreq: 'yearly' },
  { id: 'terms', path: '/terms', langs: both, index: true, priority: 0.4, changefreq: 'yearly' },
  { id: 'data', path: '/data', langs: en, index: false, priority: 0.1, changefreq: 'yearly' },
  { id: 'data-terms', path: '/data-terms', langs: en, index: false, priority: 0.1, changefreq: 'yearly' },
  { id: 'seo-chiang-mai', path: '/chiang-mai-day-trip-ai', langs: en, index: false, priority: 0.6, changefreq: 'monthly' },
  { id: 'seo-personalized', path: '/personalized-travel-itinerary', langs: en, index: false, priority: 0.6, changefreq: 'monthly' },
  { id: 'seo-ai-planner', path: '/ai-trip-planner-thailand', langs: en, index: false, priority: 0.6, changefreq: 'monthly' },
  { id: 'seo-bangkok', path: '/bangkok-itinerary-ai', langs: en, index: false, priority: 0.5, changefreq: 'monthly' },
  { id: 'seo-lampang', path: '/lampang-things-to-do', langs: en, index: false, priority: 0.5, changefreq: 'monthly' },
  // Route Pass sales pages (prerendered per slug, noindex until passes are on sale).
  { id: 'pass', path: '/pass/[slug]', langs: withZh, index: false, priority: 0.9, changefreq: 'weekly' },
  { id: 'voucher', path: '/pass/redeem-voucher', langs: withZh, index: false, priority: 0.3, changefreq: 'monthly' },
];

export const routeFor = (id: string) => WEB_ROUTES.find((r) => r.id === id);
