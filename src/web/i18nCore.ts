import i18next, { type i18n as I18n } from 'i18next';
import { initReactI18next } from 'react-i18next';
import type { Lang } from './routes';

/** One i18next instance per page: the language is fixed by the URL. */
export function createWebI18n(lang: Lang, resources: Record<string, unknown>, extra: Record<string, unknown> = {}): I18n {
  const i = i18next.createInstance();
  i.use(initReactI18next).init({
    lng: lang,
    resources: { [lang]: { translation: resources } },
    fallbackLng: false,
    supportedLngs: ['en', 'th'],
    interpolation: { escapeValue: false },
    initAsync: false,
    ...extra,
  });
  return i;
}
