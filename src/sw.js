/* Chefs’ Compass service worker — PWA installable, 0 €, aucun tracking.
   Stratégie : réseau d'abord pour les pages (contenu toujours frais),
   cache d'abord pour les assets statiques, repli hors-ligne sur l'accueil.
   L'API (autre origine) n'est jamais mise en cache : données toujours réelles. */
const CACHE = 'chefcompass-v4';
const CORE = ['./', './index.html', './manifest.webmanifest', './assets/icon-192.png', './assets/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // API Render : réseau direct

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request.url, { cache: 'no-store', credentials: 'same-origin' })
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Assets non hashés (logo, favicon, icônes : même URL à chaque version) :
  // réseau d'abord, sinon l'ancien logo reste affiché indéfiniment.
  // Bundles hashés (main.<hash>.js) : cache d'abord, l'URL change à chaque build.
  const hashed = /\.[0-9a-f]{8,}\.(js|css)$/.test(url.pathname);
  const network = fetch(request).then((res) => {
    if (res.ok && /\.(js|css|png|jpg|jpeg|webp|svg|ico|woff2?)$/.test(url.pathname)) {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(request, copy));
    }
    return res;
  });
  event.respondWith(
    hashed
      ? caches.match(request).then((cached) => cached || network)
      : network.catch(() => caches.match(request))
  );
});
