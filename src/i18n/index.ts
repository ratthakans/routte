import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import th from './locales/th.json';

// EN + TH live. Previously locked to English while the Thai locale was
// half-covered; the member surface is now translated, so language follows
// the user again: explicit choice (persisted) > device language > English.
let stored: string | null = null;
try { stored = localStorage.getItem('routte-lang'); } catch { /* private mode */ }
const device = (navigator.language || '').toLowerCase().startsWith('th') ? 'th' : 'en';

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    th: { translation: th },
  },
  lng: stored === 'th' || stored === 'en' ? stored : device,
  fallbackLng: 'en',
  supportedLngs: ['en', 'th'],
  interpolation: { escapeValue: false },
});

export function setLanguage(lang: 'en' | 'th') {
  i18n.changeLanguage(lang);
  try { localStorage.setItem('routte-lang', lang); } catch { /* best-effort */ }
}

/**
 * Set a default only when the user has never chosen one. The member app follows
 * the device, but every venue on Routte is Thai and the person holding the
 * terminal is Thai counter staff — an English till on a phone that happens to
 * be set to English is the wrong default for them. An explicit choice still
 * wins, and always will.
 */
export function setDefaultLanguage(lang: 'en' | 'th') {
  if (stored === 'en' || stored === 'th') return;
  i18n.changeLanguage(lang);
}

export default i18n;
