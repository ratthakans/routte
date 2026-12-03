'use client';
// The public pages were written for react-router. This module gives them the same few APIs on top of
// the Next.js router, so the pages stay identical: `/privacy` means `/<lang>/privacy`.
import NextLink from 'next/link';
import { useParams as useNextParams, usePathname, useRouter } from 'next/navigation';
import { useWeb } from './context';
import type { AnchorHTMLAttributes, ReactNode } from 'react';

const withLang = (lang: string, to: string) => (to === '/' ? `/${lang}` : `/${lang}${to.startsWith('/') ? '' : '/'}${to}`);

export function Link({ to, children, ...rest }: { to: string | { pathname: string; hash?: string }; children?: ReactNode } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>) {
  const { lang } = useWeb();
  const t = typeof to === 'string' ? to : `${to.pathname}${to.hash ?? ''}`;
  // Chinese exists only for the pass; everything else (home, legal, support) is linked in English.
  const l = lang === 'zh' && !t.startsWith('/pass') ? 'en' : lang;
  return <NextLink href={withLang(l, t)} {...rest}>{children}</NextLink>;
}

export function useNavigate() {
  const router = useRouter();
  const { lang } = useWeb();
  return (to: string | number) => {
    if (typeof to === 'number') { if (to < 0) router.back(); else router.forward(); return; }
    router.push(withLang(lang, to));
  };
}

export const useParams = <T extends Record<string, string> = Record<string, string>>() => useNextParams() as unknown as T;

/** Path without the language prefix, like react-router's location under a basename. */
export function useLocation() {
  const pathname = usePathname() ?? '/';
  return { pathname: pathname.replace(/^\/(th|en|zh)(?=\/|$)/, '') || '/', search: typeof window !== 'undefined' ? window.location.search : '', hash: '' };
}
