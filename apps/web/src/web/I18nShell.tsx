'use client';
import { useMemo, type ReactNode } from 'react';
import i18next from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import { WebContext, type Lang } from '@/compat/context';

/** One i18next instance per page. The language is fixed by the URL; only the strings the page uses were sent. */
export default function I18nShell({ lang, langs, resources, children }: { lang: Lang; langs: Lang[]; resources: Record<string, unknown>; children: ReactNode }) {
  const i18n = useMemo(() => {
    const i = i18next.createInstance();
    i.use(initReactI18next).init({
      lng: lang, resources: { [lang]: { translation: resources } }, fallbackLng: false,
      supportedLngs: ['en', 'th'], interpolation: { escapeValue: false }, initAsync: false,
    });
    return i;
  }, [lang, resources]);
  return (
    <I18nextProvider i18n={i18n}>
      <WebContext.Provider value={{ lang, langs }}>{children}</WebContext.Provider>
    </I18nextProvider>
  );
}
