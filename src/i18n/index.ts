import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import th from './locales/th.json';

// Locked to English. Language switcher removed by product decision.
// TH locale kept in repo so re-enabling later is a config-only change.
i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    th: { translation: th },
  },
  lng: 'en',
  fallbackLng: 'en',
  supportedLngs: ['en'],
  interpolation: { escapeValue: false },
});

// Clear any previously persisted language preference.
try { localStorage.removeItem('routte-lang'); } catch {}

export default i18n;
