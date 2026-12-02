// Stands in for '@/i18n' in the public bundle (see the alias in vite.web.config.ts).
// The member app's module bundles every locale and reads localStorage when it is
// imported. The public site instead gets one language per page: the prerendered
// HTML inlines just the strings that page uses, and the language is the URL.
import type { Lang } from './routes';

const COOKIE = 'routte-lang';

/** Remember the choice (vercel.json reads the cookie at `/`) and go to the same page in the other language. */
export function setLanguage(lang: Lang) {
  try { localStorage.setItem('routte-lang', lang); } catch { /* best-effort */ }
  try { document.cookie = `${COOKIE}=${lang}; path=/; max-age=31536000; SameSite=Lax`; } catch { /* best-effort */ }
  const { pathname, search, hash } = window.location;
  const next = /^\/(th|en)(\/|$)/.test(pathname) ? pathname.replace(/^\/(th|en)/, `/${lang}`) : `/${lang}${pathname}`;
  if (next !== pathname) window.location.assign(`${next}${search}${hash}`);
}

export function setDefaultLanguage() { /* the URL decides; nothing to default */ }

export default {};
