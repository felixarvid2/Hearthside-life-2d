// Cache only this game's shell. Save sharing is handled explicitly by the game and is never cached here.
const base = self.registration.scope;
const prefix = 'hearthside-pixel:' + base + ':';
const name = prefix + '3e47b15979d20fcd1042';
const assets = ['index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-180.png'].map(
  (f) => base + f,
);
self.addEventListener('install', (e) =>
  e.waitUntil(
    (async () => {
      const shell = await caches.open(name);
      await shell.addAll(assets.map((url) => new Request(url, { cache: 'reload' })));
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key !== name && key.startsWith(prefix)) await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  url.search = '';
  url.hash = '';
  const key = url.href === base ? assets[0] : url.href;
  if (!assets.includes(key)) return;
  e.respondWith(
    (async () => {
      try {
        const response = await fetch(e.request, { cache: 'no-cache' });
        if (response.ok || response.status < 500) return response;
      } catch {
        /* Offline. The new worker replaces these files as one bundle. */
      }
      const cached = await (await caches.open(name)).match(key);
      return cached || Response.error();
    })(),
  );
});
