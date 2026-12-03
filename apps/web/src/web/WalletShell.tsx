// Server component: both languages' strings for the wallet (pass, shared, win, system and the web-only getapp group).
import type { ReactNode } from 'react';
import en from '@/i18n/locales/en.json';
import th from '@/i18n/locales/th.json';
import webEn from '@/i18n/web/en.json';
import webTh from '@/i18n/web/th.json';
import webZh from '@/i18n/web/zh.json';
import MultiLangShell from './MultiLangShell';
import { merge } from './mergeLocales';

const GROUPS = ['pass', 'common', 'shared', 'win', 'system', 'getapp', 'operator', 'faq'];
const pick = (all: Record<string, unknown>) => Object.fromEntries(GROUPS.filter((g) => all[g] !== undefined).map((g) => [g, all[g]]));

export default function WalletShell({ children }: { children: ReactNode }) {
  // The website's own strings win over the app's; English fills any key Thai lacks.
  const enAll = pick(merge(en, webEn) as Record<string, unknown>);
  const thAll = pick(merge(th, webTh) as Record<string, unknown>);
  const zhAll = pick(webZh as unknown as Record<string, unknown>);
  const resources = { en: enAll, th: merge(enAll, thAll), zh: merge(enAll, zhAll) } as never;
  return <MultiLangShell resources={resources}>{children}</MultiLangShell>;
}
