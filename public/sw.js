const CACHE_NAME = 'centicopia-v6';
const BUILT_ASSETS = []; // replaced at build
const APP_SHELL = [
  '/',
  '/pages/accounts.html',
  '/pages/parties.html',
  '/pages/categories.html',
  '/pages/import.html',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/CentiCopia.webp',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const urls = [...APP_SHELL, ...BUILT_ASSETS];
      await cache.addAll([...new Set(urls)]);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      const stale = keys.filter((key) => key !== CACHE_NAME);
      return Promise.all(stale.map((key) => caches.delete(key))).then(() =>
        self.clients.claim(),
      );
    }),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  if (new URL(request.url).origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('/')));
    return;
  }

  // Page fragments hold DOM ids that the JS looks up at startup, so a stale
  // cached fragment can break the whole app. Fetch them fresh when online and
  // fall back to the cache only offline.
  if (new URL(request.url).pathname.startsWith('/pages/')) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (!response.redirected) {
            caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(request, response.clone()));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          // Precache entries have no query string; match those too offline.
          const pathname = new URL(request.url).pathname;
          return caches.match(pathname);
        }),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached && !cached.redirected) return cached;
      return fetch(request).then((response) => {
        if (!response.redirected) {
          caches
            .open(CACHE_NAME)
            .then((cache) => cache.put(request, response.clone()));
        }
        return response;
      });
    }),
  );
});
