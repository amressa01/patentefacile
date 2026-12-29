// PatenteFacile service worker: the app shell and hashed assets
// are cached so the installed PWA opens instantly and lessons
// already fetched keep working on a weak connection. Actions
// (POST /actions) always go to the network — progress is never
// served stale from a cache.
//
// Stability (28-12-2026 blank beige screen) + forced update
// (29-12-2026, Amr video: old click sound alive on iPhone):
// the new shell precaches completely (index + hashed JS/CSS)
// before it can activate, so activation never serves a half-
// arrived deploy. The page asks a fully-installed waiting
// worker to skipWaiting ONLY before any interaction, then
// reloads once — a stale bundle cannot survive a cold open
// or a return to the foreground. No clients.claim, no reload
// on controllerchange, never a mid-lesson takeover.
const CACHE = "patentefacile-pages-v40";
const PRECACHE = ["./","./index.html","./manifest.webmanifest","./main-bp9mnp9x.js","./App-3bk2dp2k.js","./main-g4k0fyhy.css"];

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    void self.skipWaiting();
  }
});

self.addEventListener("install", (event) => {
  // cache:"reload" — GitHub Pages serves max-age=600, and a
  // precache filled from that HTTP cache would reinstall the
  // stale shell under the new cache name.
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE.map((u) => new Request(u, { cache: "reload" })))),
  );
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
      // Revalidate the shell on every navigation (cheap ETag
      // 304 when unchanged) so a stale index.html in the HTTP
      // cache can never pin the phone to an old bundle.
      fetch(event.request, { cache: "no-cache" })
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
