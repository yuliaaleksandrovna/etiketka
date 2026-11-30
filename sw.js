const prefix = 'etiketka-app-';
const version = `${prefix}1`;
const files = [
  './', './index.html', './style.css', './app.js', './dataset.js', './search.js',
  './pwa.js', './manifest.webmanifest', './assets/app-192.png', './assets/app-512.png',
  './assets/bereg.png', './assets/sklon.png', './assets/dolina.png', './assets/kamen.png',
  './assets/reka.png', './assets/les.png', './assets/test-bereg-0.png',
  './assets/test-dolina-2.png', './assets/unknown-label-0.png'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(version).then(cache => cache.addAll(files)));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const obsolete = (await caches.keys()).filter(key => key.startsWith(prefix) && key !== version);
    await Promise.all(obsolete.map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin ||
      !url.href.startsWith(self.registration.scope) || url.pathname.includes('/api/')) return;
  event.respondWith((async () => {
    try {
      return await fetch(request);
    } catch (error) {
      const cache = await caches.open(version);
      const response = await cache.match(request, { ignoreSearch: true });
      if (response) return response;
      if (request.mode !== 'navigate') throw error;
      return new Response('Эта страница требует подключения. Поиск по демонстрационному каталогу доступен на главной.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }
  })());
});
