'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { I18nProvider } from '@/compat/react-i18next';
import { WebContext, type Lang } from '@/compat/context';

/** For pages whose language isn't in the URL (the pass wallet, opened from an email link): both languages are
 *  loaded; the URL prefix (/th/…, /en/…), else the saved choice, else the device picks one after hydration; the toggle switches in place. */
export default function MultiLangShell({ resources, children }: { resources: Record<Lang, Record<string, unknown>>; children: ReactNode }) {
  const [lang, setLang] = useState<Lang>('en');

  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem('routte-lang'); } catch { /* private mode */ }
    const prefixed = /^\/(th|en|zh)\//.exec(window.location.pathname)?.[1];
    const known = (v: unknown): v is Lang => v === 'th' || v === 'en' || v === 'zh';
    const device = navigator.language?.toLowerCase() ?? '';
    const first: Lang = known(prefixed) ? prefixed : known(saved) ? saved : device.startsWith('th') ? 'th' : device.startsWith('zh') ? 'zh' : 'en';
    setLang(first);
    const on = (e: Event) => setLang((e as CustomEvent<Lang>).detail);
    window.addEventListener('routte:lang', on);
    return () => window.removeEventListener('routte:lang', on);
  }, []);

  useEffect(() => { document.documentElement.lang = lang === 'zh' ? 'zh-Hans' : lang; }, [lang]);

  return (
    <I18nProvider language={lang} resources={resources[lang]}>
      <WebContext.Provider value={{ lang, langs: ['en'] }}>{children}</WebContext.Provider>
    </I18nProvider>
  );
}
