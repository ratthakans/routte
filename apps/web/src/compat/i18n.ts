// Stands in for '@/i18n' in these pages. The language is the URL, so switching language navigates to the
// same page under the other prefix (and remembers the choice in a cookie that the redirects read).
import type { Lang } from './context';

export function setLanguage(lang: Lang) {
  try { localStorage.setItem('routte-lang', lang); } catch { /* best-effort */ }
  try { document.cookie = `routte-lang=${lang}; path=/; max-age=31536000; SameSite=Lax`; } catch { /* best-effort */ }
  const { pathname, search, hash } = window.location;
  // The wallet link has no language prefix (it is fixed by the purchase email): switch in place.
  if (pathname.startsWith('/pass/w/')) { window.dispatchEvent(new CustomEvent('routte:lang', { detail: lang })); return; }
  const next = /^\/(th|en|zh)(\/|$)/.test(pathname) ? pathname.replace(/^\/(th|en|zh)/, `/${lang}`) : `/${lang}${pathname}`;
  if (next !== pathname) window.location.assign(`${next}${search}${hash}`);
}

export function setDefaultLanguage() { /* the URL decides */ }
export default {};
