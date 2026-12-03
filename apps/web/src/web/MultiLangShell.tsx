'use client';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import i18next from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import { WebContext, type Lang } from '@/compat/context';

/** For pages whose language isn't in the URL (the pass wallet, opened from an email link): both languages are
 *  loaded, the device or saved choice picks one after hydration, and the toggle switches in place. */
export default function MultiLangShell({ resources, children }: { resources: Record<Lang, Record<string, unknown>>; children: ReactNode }) {
  const [lang, setLang] = useState<Lang>('en');
  const i18n = useMemo(() => {
    const i = i18next.createInstance();
    i.use(initReactI18next).init({
      lng: 'en', resources: { en: { translation: resources.en }, th: { translation: resources.th } }, fallbackLng: 'en',
      supportedLngs: ['en', 'th'], interpolation: { escapeValue: false }, initAsync: false,
    });
    return i;
  }, [resources]);

  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem('routte-lang'); } catch { /* private mode */ }
    const first: Lang = saved === 'th' || saved === 'en' ? saved : navigator.language?.toLowerCase().startsWith('th') ? 'th' : 'en';
    setLang(first);
    const on = (e: Event) => setLang((e as CustomEvent<Lang>).detail);
    window.addEventListener('routte:lang', on);
    return () => window.removeEventListener('routte:lang', on);
  }, []);

  useEffect(() => { i18n.changeLanguage(lang); document.documentElement.lang = lang; }, [lang, i18n]);

  return (
    <I18nextProvider i18n={i18n}>
      <WebContext.Provider value={{ lang, langs: ['en'] }}>{children}</WebContext.Provider>
    </I18nextProvider>
  );
}
