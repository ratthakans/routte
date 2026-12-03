// Stands in for '@/i18n' in these pages. The language is the URL, so switching language navigates to the
// same page under the other prefix (and remembers the choice in a cookie that the redirects read).
import type { Lang } from './context';

export function setLanguage(lang: Lang) {
  try { localStorage.setItem('routte-lang', lang); } catch { /* best-effort */ }
  try { document.cookie = `routte-lang=${lang}; path=/; max-age=31536000; SameSite=Lax`; } catch { /* best-effort */ }
  const { pathname, search, hash } = window.location;
  const next = /^\/(th|en)(\/|$)/.test(pathname) ? pathname.replace(/^\/(th|en)/, `/${lang}`) : `/${lang}${pathname}`;
  if (next !== pathname) window.location.assign(`${next}${search}${hash}`);
}

export function setDefaultLanguage() { /* the URL decides */ }
export default {};
