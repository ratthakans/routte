// Server component: both languages' strings for the wallet (pass, shared, win, system and the web-only getapp group).
import type { ReactNode } from 'react';
import en from '@/i18n/locales/en.json';
import th from '@/i18n/locales/th.json';
import webEn from '@/i18n/web/en.json';
import webTh from '@/i18n/web/th.json';
import MultiLangShell from './MultiLangShell';

const GROUPS = ['pass', 'common', 'shared', 'win', 'system', 'getapp', 'operator'];
const pick = (all: Record<string, unknown>) => Object.fromEntries(GROUPS.filter((g) => all[g] !== undefined).map((g) => [g, all[g]]));
// English fills any key Thai lacks.
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const merge = (a: unknown, b: unknown): unknown => (isObj(a) && isObj(b) ? Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [k, merge(a[k], b[k])])) : b ?? a);

export default function WalletShell({ children }: { children: ReactNode }) {
  const enAll = pick({ ...en, ...webEn });
  const resources = { en: enAll, th: merge(enAll, pick({ ...th, ...webTh })) } as never;
  return <MultiLangShell resources={resources}>{children}</MultiLangShell>;
}
