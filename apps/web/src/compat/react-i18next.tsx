'use client';
// A ~1 KB stand-in for react-i18next on the public site (i18next + react-i18next were about 22 KB gzip of first-load JS).
// It supports exactly what the pages use: dotted keys, {{interpolation}}, returnObjects, and i18n.language.
// Missing keys return the key, as i18next does.
import { createContext, useContext, useMemo, type ReactNode } from 'react';

type Resources = Record<string, unknown>;
type Opts = Record<string, unknown> & { returnObjects?: boolean };

const lookup = (res: Resources, key: string): unknown => key.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Resources)[k] : undefined), res);

export function makeT(res: Resources) {
  return (key: string, opts?: Opts): never => {
    const v = lookup(res, key);
    if (v === undefined) return key as never;
    if (typeof v === 'string') return (opts ? v.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, n) => (opts[n] === undefined ? `{{${n}}}` : String(opts[n]))) : v) as never;
    return (opts?.returnObjects ? v : key) as never;
  };
}

interface Ctx { language: string; t: ReturnType<typeof makeT> }
const I18nCtx = createContext<Ctx>({ language: 'en', t: (k) => k as never });

export function I18nProvider({ language, resources, children }: { language: string; resources: Resources; children: ReactNode }) {
  const value = useMemo(() => ({ language, t: makeT(resources) }), [language, resources]);
  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>;
}

export function useTranslation() {
  const { language, t } = useContext(I18nCtx);
  return { t, i18n: { language } };
}
