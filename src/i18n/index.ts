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

export default i18n;
