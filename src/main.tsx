import { createRoot } from "react-dom/client";
import { HelmetProvider } from "react-helmet-async";
import App from "./App.tsx";
import "./index.css";
import "./i18n";
import { installNativeGeolocation } from "./lib/nativeGeolocation";

// Before anything asks for a position — see the file for why.
installNativeGeolocation();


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
// Lightweight error telemetry → analytics_events (client_error). Capped per
// session so a render loop can't flood the table.
let errorReports = 0;
const reportError = (msg: string, source?: string) => {
  if (errorReports >= 5 || !msg || isChunkErr(msg)) return; // chunk errors self-heal via reload
  errorReports += 1;
  import('./lib/analytics')
    .then(({ track }) => track('client_error', { message: msg.slice(0, 500), source, path: window.location.pathname }))
    .catch(() => {});
};

window.addEventListener('error', (e) => {
  tryRecover(e.message || '');
  reportError(e.message || '', e.filename);
});
window.addEventListener('unhandledrejection', (e) => {
  const reason: any = e.reason;
  const msg = reason?.message || String(reason || '');
  tryRecover(msg);
  reportError(msg, 'unhandledrejection');
});

createRoot(document.getElementById("root")!).render(
  <HelmetProvider>
    <App />
  </HelmetProvider>
);

// Web Vitals — sampled production ingest + dev console log.
import('./lib/webVitals').then(({ initWebVitals }) => initWebVitals()).catch(() => {});
