import { createRoot } from "react-dom/client";
import { HelmetProvider } from "react-helmet-async";
import App from "./App.tsx";
import "./index.css";
import "./i18n";


// Default dark mode
const savedTheme = localStorage.getItem('routte-theme');
if (savedTheme === 'light') {
  document.documentElement.classList.add('light');
  document.documentElement.classList.remove('dark');
} else {
  document.documentElement.classList.add('dark');
  document.documentElement.classList.remove('light');
}

// Stale chunk recovery — counter-based: reload up to 2x, reset after 60s clean.
const COUNT_KEY = 'routte-chunk-reload-count';
const STAMP_KEY = 'routte-chunk-reload-stamp';
const MAX_RELOADS = 2;
const isChunkErr = (msg: string) =>
  /Importing a module script failed|Failed to fetch dynamically imported module|Loading chunk \d+ failed|error loading dynamically imported module/i.test(msg);

// Reset counter if last error was >60s ago (success window passed)
const lastStamp = Number(sessionStorage.getItem(STAMP_KEY) || 0);
if (lastStamp && Date.now() - lastStamp > 60_000) {
  sessionStorage.removeItem(COUNT_KEY);
  sessionStorage.removeItem(STAMP_KEY);
}

const tryRecover = (msg: string) => {
  if (!isChunkErr(msg)) return;
  const count = Number(sessionStorage.getItem(COUNT_KEY) || 0);
  if (count >= MAX_RELOADS) return; // give up — ErrorBoundary shows Reload button
  sessionStorage.setItem(COUNT_KEY, String(count + 1));
  sessionStorage.setItem(STAMP_KEY, String(Date.now()));
  window.location.reload();
};
window.addEventListener('error', (e) => tryRecover(e.message || ''));
window.addEventListener('unhandledrejection', (e) => {
  const reason: any = e.reason;
  tryRecover(reason?.message || String(reason || ''));
});

createRoot(document.getElementById("root")!).render(
  <HelmetProvider>
    <App />
  </HelmetProvider>
);

// Web Vitals — sampled production ingest + dev console log.
import('./lib/webVitals').then(({ initWebVitals }) => initWebVitals()).catch(() => {});
