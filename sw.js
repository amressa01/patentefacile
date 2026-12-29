// PatenteFacile service worker: the app shell and hashed assets
// are cached so the installed PWA opens instantly and lessons
// already fetched keep working on a weak connection. Actions
// (POST /actions) always go to the network — progress is never
// served stale from a cache.
//
// Stability (28-12-2026 blank beige screen): a new worker
// NEVER skipWaiting/clients.claim and the page never reloads
// on controllerchange. The new shell precaches completely
// (index + hashed JS/CSS) while the old version keeps
// running, and it takes over on the next cold open only.
const CACHE = "patentefacile-pages-v38";
const PRECACHE = ["./","./index.html","./manifest.webmanifest","./main-40ffvmfx.js","./App-anwf4cky.js","./main-g4k0fyhy.css"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
      // 1000-user rule: the cache is capped; oldest entries go
      // first so hashed assets from old builds cannot grow it
      // without bound between cache-name bumps.
      const cache = await caches.open(CACHE);
      const entries = await cache.keys();
      for (const req of entries.slice(0, Math.max(0, entries.length - 300)))
        await cache.delete(req);
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.pathname.endsWith("/actions")) return;
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put("./index.html", copy));
          }
          return res;
        })
        .catch(() => caches.match("./index.html")),
    );
    return;
  }
  event.respondWith(
    caches.match(event.request).then(
      (hit) =>
        hit ??
        fetch(event.request)
          .then((res) => {
            if (
              res.ok &&
              url.origin === self.location.origin &&
              /\.(?:js|css|json|png|jpg|jpeg|webp|svg|woff2?|webmanifest)$/.test(url.pathname)
            ) {
              const copy = res.clone();
              caches.open(CACHE).then((cache) => cache.put(event.request, copy));
            }
            return res;
          })
          .catch(() => caches.match(event.request)),
    ),
  );
});
