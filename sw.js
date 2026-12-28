// This address is retired (Amr, 28-12-2026: one link only).
// Clear every cache and unregister so no stale app shell
// survives here; index.html redirects to the one link.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .then(() => self.registration.unregister())
      .then(() => self.clients.matchAll({ type: "window" }))
      .then((clients) => clients.forEach((c) => c.navigate(c.url).catch(() => {}))),
  );
});
