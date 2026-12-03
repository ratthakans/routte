// Server component: both languages' strings for the wallet (pass, shared, win, system and the web-only getapp group).
import type { ReactNode } from 'react';
import en from '@/i18n/locales/en.json';
import th from '@/i18n/locales/th.json';
import webEn from '@/i18n/web/en.json';
import webTh from '@/i18n/web/th.json';
import MultiLangShell from './MultiLangShell';

const GROUPS = ['pass', 'common', 'shared', 'win', 'system', 'getapp'];
const pick = (all: Record<string, unknown>) => Object.fromEntries(GROUPS.filter((g) => all[g] !== undefined).map((g) => [g, all[g]]));

export default function WalletShell({ children }: { children: ReactNode }) {
  const resources = { en: pick({ ...en, ...webEn }), th: pick({ ...th, ...webTh }) } as never;
  return <MultiLangShell resources={resources}>{children}</MultiLangShell>;
}
