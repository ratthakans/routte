// Minimal offline-shell service worker for the Routte Merchant PWA.
// - Never touches cross-origin requests (Supabase stays network-only).
// - Same-origin /assets/* (hashed build output): cache-first with background
//   refresh, and only when the response really is JS/CSS/font/image — a host
//   that answers a missing chunk with index.html must not get that HTML pinned
//   under a .js URL forever. Everything else same-origin is network-only.
// - Navigations: network-first, fall back to the cached app shell offline.
//
// public/ is shared by all three sites, so this file ships with the member
// site and admin too — but only src/merchant/main.tsx registers it, and only on
// the web (never inside the Capacitor webview).
//
// Bump the version when this file's caching changes; activate drops every
// other routte-merchant-* cache so old shells and assets don't pile up.
const CACHE = 'routte-merchant-v3';
// Hashed assets are immutable, so every deploy adds new names and the old ones
// are dead weight. Keep the newest MAX_ASSETS (shell entries are exempt).
const MAX_ASSETS = 150;
const CACHEABLE_TYPE = /^(application\/javascript|text\/javascript|application\/x-javascript|text\/css|font\/|application\/font|application\/vnd\.ms-fontobject|image\/)/i;
const isAsset = (url) => url.pathname.startsWith('/assets/');
const cacheableAsset = (res) =>
  !!res && res.status === 200 && !res.redirected && res.type === 'basic'
  && CACHEABLE_TYPE.test(res.headers.get('content-type') || '');

// Cache keys come back in insertion order; drop the oldest assets past the cap.
const trimAssets = (c) =>
  c.keys().then((keys) => {
    const assets = keys.filter((k) => isAsset(new URL(k.url)));
    const extra = assets.length - MAX_ASSETS;
    return extra > 0 ? Promise.all(assets.slice(0, extra).map((k) => c.delete(k))) : undefined;
  });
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

  // Anything that isn't a hashed build asset (manifest, icons, the SW
  // itself, data files) goes to the network as normal.
  if (!isAsset(url)) return;

  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (cacheableAsset(res)) {
            const copy = res.clone();
            caches.open(CACHE)
              .then((c) => c.put(req, copy).then(() => trimAssets(c)))
              .catch(() => {});
          }
          return res;
        })
        .catch(() => cached || Response.error());
      return cached || network;
    }),
  );
});
