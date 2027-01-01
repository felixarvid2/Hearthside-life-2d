// Cache only this game's shell. Save sharing is handled explicitly by the game and is never cached here.
const base = self.registration.scope;
const prefix = 'hearthside-pixel:' + base + ':';
const name = prefix + 'd42b7ea1850349ebf485';
const assets = ['index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-180.png'].map(
  (f) => base + f,
);
const build = '74c2d50aed';

// Old and new Pages assets can briefly be served together. Never activate
// a new worker with the previous HTML. Only the first bytes are needed.
async function matchingPage(page) {
  const reader = page?.body?.getReader();
  if (!reader) return false;
  const marker = '<meta name="hearthside-build" content="' + build + '"';
  const decoder = new TextDecoder();
  let head = '';
  try {
    while (head.length < 512) {
      const { done, value } = await reader.read();
      if (done) break;
      head += decoder.decode(value.subarray(0, 512));
      if (head.includes(marker)) return true;
    }
    return false;
  } finally {
    reader.cancel().catch(() => {});
  }
}

// Old controllers can finish a request during activation. Avoid opening
// old caches for reads and collect any leftover shells after claiming tabs.
// Never remove a different build that is currently being installed.
async function discardPrevious() {
  for (const key of await caches.keys()) {
    if (key === name || !key.startsWith(prefix)) continue;
    if (
      self.registration.installing ||
      self.registration.waiting ||
      self.registration.active?.scriptURL !== self.location.href
    )
      return;
    await caches.delete(key);
  }
}

async function missingAssets() {
  if (!(await caches.has(name))) return assets;
  const keys = await (await caches.open(name)).keys();
  const urls = new Set(keys.map((r) => r.url));
  return assets.filter((url) => !urls.has(url));
}
let saving;
function storeShell() {
  if (!saving)
    saving = (async () => {
      const missing = await missingAssets();
      if (!missing.length) return;
      // During a rolling update the new worker can arrive before index.html.
      // Validate every response before opening a destination cache. A failed
      // repair must not discard a still-playable installation of this build.
      const pages = await Promise.all(missing.map((url) => fetch(url, { cache: 'reload' })));
      if (pages.some((r) => !r.ok) || (missing[0] === assets[0] && !(await matchingPage(pages[0].clone()))))
        throw Error('Incomplete or mismatched offline copy');
      const existed = await caches.has(name);
      const shell = await caches.open(name);
      try {
        await Promise.all(missing.map((key, i) => shell.put(key, pages[i])));
      } catch (error) {
        if (!existed) await caches.delete(name);
        throw error;
      }
    })().finally(() => {
      saving = undefined;
    });
  return saving;
}
self.addEventListener('install', (e) => {
  // A browser can revalidate yesterday's script URL while loading a
  // newer document. Only install a worker under its own build identifier.
  const requested = new URL(self.location.href).searchParams.get('build');
  if (requested && requested !== build) {
    e.waitUntil(Promise.reject(Error('Stale worker URL')));
    return;
  }
  e.waitUntil(storeShell().then(() => self.skipWaiting()));
});
self.addEventListener('message', (e) => {
  if (e.data?.type !== 'hearthside-check' || !e.source) return;
  e.waitUntil(
    (async () => {
      let saved = false;
      if (e.data.build === build && self.registration.active?.scriptURL === self.location.href) {
        try {
          saved = (await missingAssets()).length === 0;
          if (!saved && e.data.online && self.registration.active?.scriptURL === self.location.href) {
            await storeShell();
            saved = (await missingAssets()).length === 0;
          }
          if (saved) await discardPrevious();
        } catch {
          // Keep the status unconfirmed if storage is unavailable or full.
        }
      }
      e.source.postMessage({ type: 'hearthside-copy', build, saved });
    })(),
  );
});
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      await self.clients.claim();
      await discardPrevious();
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
      const cached = await caches.match(key, { cacheName: name });
      return cached || Response.error();
    })(),
  );
});
