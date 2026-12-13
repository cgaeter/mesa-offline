const CACHE_NAME = 'mesa-offline-v11';

const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon.svg',
  './styles/base.css',
  './vendor/qrcode.min.js',
  './vendor/jsQR.js',
  './vendor/qr-gen.js',
  './core/app.js',
  './core/registry.js',
  './core/transport-local.js',
  './core/transport-webrtc-qr.js',
  './core/sdp-codec.js',
  './core/qr-scanner.js',
  './core/rules-modal.js',
  './games/duelo-cartas/index.js',
  './games/duelo-cartas/rules.js',
  './games/duelo-cartas/ui.js',
  './games/panel-cruzado/index.js',
  './games/panel-cruzado/rules.js',
  './games/panel-cruzado/ui.js',
  './games/la-conquista/index.js',
  './games/la-conquista/rules.js',
  './games/la-conquista/ui.js',
  './games/codigo-robado/index.js',
  './games/codigo-robado/rules.js',
  './games/codigo-robado/ui.js',
  './games/mercado-bolsillo/index.js',
  './games/mercado-bolsillo/rules.js',
  './games/mercado-bolsillo/ui.js',
  './games/juez-corrupto/index.js',
  './games/juez-corrupto/rules.js',
  './games/juez-corrupto/ui.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/sw.js')) return;

  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(event.request)
        .then((response) => {
          if (!response || response.status !== 200 || response.type !== 'basic') {
            return response;
          }
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          return response;
        })
        .catch(() => caches.match('./index.html'));
    })
  );
});

