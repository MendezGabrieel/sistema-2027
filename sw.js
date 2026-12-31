/* Sistema 2027 — Service Worker
 * Caché versionada + stale-while-revalidate para los archivos locales.
 * - Ignora requests que no sean GET y requests a otros orígenes.
 * - Todas las rutas son relativas al scope (funciona en GitHub Pages bajo subdirectorio).
 * Para forzar actualización de caché en una nueva versión: cambiar CACHE_VERSION.
 */
const CACHE_VERSION = 'sistema2027-v2';
const ASSETS = ['./', './index.html', './manifest.json', './icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;                 // solo GET
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;  // ignorar externos (links a Drive, Campus, etc.)

  // Revalidación en segundo plano: actualiza la caché si hay red.
  const network = fetch(req).then((res) => {
    if (res && res.ok && res.type === 'basic') {
      const copy = res.clone();
      caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy));
    }
    return res;
  });
  event.waitUntil(network.then(() => undefined, () => undefined));

  event.respondWith(
    caches.open(CACHE_VERSION).then(async (cache) => {
      let cached = await cache.match(req, { ignoreSearch: true });
      if (!cached && req.mode === 'navigate') cached = await cache.match('./index.html');
      if (cached) return cached;                    // stale: respuesta inmediata desde caché
      try {
        return await network;                       // sin caché: red
      } catch (err) {
        return new Response('Sin conexión', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      }
    })
  );
});
