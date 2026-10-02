// Minimal offline-shell service worker for the Routte Merchant PWA.
// - Never touches cross-origin requests (Supabase stays network-only).
// - Same-origin GET assets: cache-first with background refresh.
// - Navigations: network-first, fall back to the cached app shell offline.
//
// public/ is shared by all three sites, so this file ships with the member
// site and admin too — but only src/merchant/main.tsx registers it, and only on
// the web (never inside the Capacitor webview).
//
// Bump the version when this file's caching changes; activate drops every
// other routte-merchant-* cache so old shells and assets don't pile up.
const CACHE = 'routte-merchant-v2';
const SHELL = ['/', '/index.html'];

// Re-wrap a redirected response: a navigation can't be answered with one
// ("redirected response was used for a request whose redirect mode is not
// follow"), and a host with clean URLs answers /index.html with a redirect.
const unredirect = (res) =>
  res && res.redirected
    ? res.blob().then((b) => new Response(b, { status: res.status, statusText: res.statusText, headers: res.headers }))
    : res;

self.addEventListener('install', (e) => {
  // Navigations never went through the asset cache, so the offline fallback
  // looked up an index.html that was never stored and the browser showed its
  // own error page. Fetch the shell up front. Per-entry and best-effort: one
  // 404 must not abort the install.
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(SHELL.map((path) =>
        fetch(new Request(path, { cache: 'reload' }))
          .then(unredirect)
          .then((res) => (res && res.ok ? c.put(path, res) : undefined))
          .catch(() => undefined),
      )))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith('routte-merchant-') && k !== CACHE).map((k) => caches.delete(k)),
      ))
      .then(() => self.clients.claim()),
  );
});

const shell = () =>
  caches.open(CACHE).then((c) => c.match('/').then((r) => r || c.match('/index.html')));

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // leave API/Supabase alone

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          // Keep the shell fresh: every route rewrites to the same index.html,
          // so a good navigation response IS the current shell.
          if (res && res.ok && !res.redirected) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put('/', copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => shell().then((r) => r || Response.error())),
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    }),
  );
});
