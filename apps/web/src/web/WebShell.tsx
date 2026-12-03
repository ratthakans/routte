// Server component: picks the strings one page needs (route-groups.json) in the page's language,
// English filling any gap, and hands them to the client provider.
import type { ReactNode } from 'react';
import en from '@/i18n/locales/en.json';
import th from '@/i18n/locales/th.json';
import webEn from '@/i18n/web/en.json';
import webTh from '@/i18n/web/th.json';
import webZh from '@/i18n/web/zh.json';
import groups from '@/i18n/route-groups.json';
import { routeFor } from './routes';
import I18nShell from './I18nShell';
import { merge } from './mergeLocales';
import type { Lang } from '@/compat/context';

// `web/*.json` holds strings only the website uses (the app's locale files stay a verbatim copy).
const EN = merge(en, webEn) as Record<string, unknown>;
// zh covers the pass pages (machine-drafted, see web/zh.json); anything it lacks is English.
const LOCALES: Record<Lang, Record<string, unknown>> = { en: EN, th: merge(th, webTh) as Record<string, unknown>, zh: merge(EN, webZh) as Record<string, unknown> };
export default function WebShell({ lang, route, children }: { lang: string; route: string; children: ReactNode }) {
  const l: Lang = lang === 'th' || lang === 'zh' ? lang : 'en';
  const resources: Record<string, unknown> = {};
  for (const g of (groups as Record<string, string[]>)[route] ?? []) {
    const v = merge(LOCALES.en[g], LOCALES[l][g]);
    if (v !== undefined) resources[g] = v;
  }
  return <I18nShell lang={l} langs={routeFor(route)?.langs ?? ['en']} resources={resources}>{children}</I18nShell>;
}
