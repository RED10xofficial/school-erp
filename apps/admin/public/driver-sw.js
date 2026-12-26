/**
 * F60 — keeps a copy of the driver's page on the phone, so that it opens again without internet.
 * Only the page itself: nothing from /v1, so no names of children.
 */
const CACHE = 'driver-page';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

const isPagePart = (url) => url.origin === self.location.origin && !url.pathname.startsWith('/v1');

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || !isPagePart(url)) return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          event.waitUntil(caches.open(CACHE).then((cache) => cache.put(event.request.url, copy)));
        }
        return res;
      })
      .catch(async () => (await caches.match(event.request.url)) ?? Response.error()),
  );
});

/** The page names its own parts: on the first visit they came before this worker did. */
self.addEventListener('message', (event) => {
  const parts = event.data.map((name) => new URL(name, self.location.origin)).filter(isPagePart).map(String);
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const have = (await cache.keys()).map((request) => request.url);
      await Promise.all(have.filter((url) => !parts.includes(url)).map((url) => cache.delete(url)));
      await Promise.allSettled(parts.filter((url) => !have.includes(url)).map((url) => cache.add(url)));
    })(),
  );
});
