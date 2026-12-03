import type { MetadataRoute } from 'next';
import { WEB_ROUTES } from '@/web/routes';

const BASE = 'https://routte.to';

// Generated from the route table: every indexable page in every language, with hreflang alternates.
export default function sitemap(): MetadataRoute.Sitemap {
  return WEB_ROUTES.filter((r) => r.index).flatMap((r) => {
    const url = (l: string) => `${BASE}/${l}${r.path}`;
    const languages = Object.fromEntries(r.langs.map((l) => [l, url(l)]));
    return r.langs.map((l) => ({ url: url(l), lastModified: new Date(), changeFrequency: r.changefreq, priority: r.priority, alternates: { languages } }));
  });
}
