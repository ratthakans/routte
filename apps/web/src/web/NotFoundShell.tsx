// Server component: the 404's strings in all three languages; the browser picks from the URL prefix, saved choice or device.
import type { ReactNode } from 'react';
import en from '@/i18n/locales/en.json';
import th from '@/i18n/locales/th.json';
import webEn from '@/i18n/web/en.json';
import webTh from '@/i18n/web/th.json';
import webZh from '@/i18n/web/zh.json';
import MultiLangShell from './MultiLangShell';
import { merge } from './mergeLocales';

const system = (all: unknown) => ({ system: (all as { system: unknown }).system });

export default function NotFoundShell({ children }: { children: ReactNode }) {
  const enS = system(merge(en, webEn));
  const resources = { en: enS, th: merge(enS, system(merge(th, webTh))), zh: merge(enS, system(webZh)) } as never;
  return <MultiLangShell resources={resources}>{children}</MultiLangShell>;
}
