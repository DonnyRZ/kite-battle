// The build injects manifest. Activate only after the previous game tabs are closed.
const cacheName = "kite-battle-" + manifest.revision;
const paths = new Set(manifest.assets);
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(cacheName).then((cache) => cache.addAll(manifest.assets)),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((n) => n.startsWith("kite-battle-") && n !== cacheName)
            .map((n) => caches.delete(n)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.method !== "GET" ||
    url.origin !== self.location.origin ||
    !paths.has(url.pathname)
  )
    return;
  event.respondWith(
    caches
      .open(cacheName)
      .then((cache) => cache.match(url.pathname))
      .then((r) => r || fetch(event.request)),
  );
});
