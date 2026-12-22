const CACHE = 'gita-moments-v17';

const FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './foundation/theme.css',
  './birthday.css',
  './js/birthday.js',
  './assets/birthday/greatvibes-latin.woff2',
  './assets/birthday/cormorantgaramond-latin.woff2',
  './assets/birthday/lotus-garden.svg',
  './assets/birthday/starlight.svg',
  './assets/birthday/bansuri-768.webp',
  './assets/birthday/bansuri-1536.webp',
  './assets/chakra-mandala.svg',
  './assets/lotus-divider.svg',
  './assets/divine-star.svg',
  './js/qr.js',
  './js/sanctuary-audio.js',
  './js/sanctuary-features.js',
  './js/admin-studio.js',
  './data/chapters.json',
  './data/ATTRIBUTION.md',
  './data/shlokas/ch01.json',
  './data/shlokas/ch02.json',
  './data/shlokas/ch03.json',
  './data/shlokas/ch04.json',
  './data/shlokas/ch05.json',
  './data/shlokas/ch06.json',
  './data/shlokas/ch07.json',
  './data/shlokas/ch08.json',
  './data/shlokas/ch09.json',
  './data/shlokas/ch10.json',
  './data/shlokas/ch11.json',
  './data/shlokas/ch12.json',
  './data/shlokas/ch13.json',
  './data/shlokas/ch14.json',
  './data/shlokas/ch15.json',
  './data/shlokas/ch16.json',
  './data/shlokas/ch17.json',
  './data/shlokas/ch18.json'
];

// Install the new service worker
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(FILES);
      await self.skipWaiting();
    })()
  );
});

// Delete old cache and activate immediately
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();

      await Promise.all(
        keys
          .filter(
            (key) =>
              key.startsWith('gita-moments-') &&
              key !== CACHE
          )
          .map((key) => caches.delete(key))
      );

      await self.clients.claim();
    })()
  );
});

// Fetch updated HTML from network first
self.addEventListener('fetch', (event) => {
  const request = event.request;

  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith('/api/') || url.pathname === '/health') return;

  const isHTML =
    request.mode === 'navigate' ||
    url.pathname.endsWith('/index.html');

  const isServiceWorker = url.pathname.endsWith('/sw.js');

  if (isHTML || isServiceWorker) {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request, {
            cache: 'no-store'
          });

          if (
            response.ok &&
            !isServiceWorker &&
            !url.search
          ) {
            const cache = await caches.open(CACHE);
            await cache.put(request, response.clone());
          }

          return response;
        } catch (error) {
          return (
            (await caches.match(request)) ||
            (await caches.match('./index.html')) ||
            Response.error()
          );
        }
      })()
    );

    return;
  }

  // Use cached static files when available
  event.respondWith(
    (async () => {
      const cached = await caches.match(request);

      if (cached) return cached;

      try {
        const response = await fetch(request);

        if (response.ok && !url.search) {
          const cache = await caches.open(CACHE);
          await cache.put(request, response.clone());
        }

        return response;
      } catch (error) {
        return Response.error();
      }
    })()
  );
});
