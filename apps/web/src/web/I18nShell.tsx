'use client';
import type { ReactNode } from 'react';
import { I18nProvider } from '@/compat/react-i18next';
import { WebContext, type Lang } from '@/compat/context';

/** The language is fixed by the URL; only the strings the page uses were sent. */
export default function I18nShell({ lang, langs, resources, children }: { lang: Lang; langs: Lang[]; resources: Record<string, unknown>; children: ReactNode }) {
  return (
    <I18nProvider language={lang} resources={resources}>
      <WebContext.Provider value={{ lang, langs }}>{children}</WebContext.Provider>
    </I18nProvider>
  );
}
