// PatenteFacile service worker: the app shell and hashed assets
// are cached so the installed PWA opens instantly and lessons
// already fetched keep working on a weak connection. Actions
// (POST /actions) always go to the network — progress is never
// served stale from a cache.
//
// Stability (Amr, 28-12-2026 blank beige screen): a new worker
// NEVER skipWaiting/clients.claim and the page never reloads
// on controllerchange. The new shell precaches completely
// (index + hashed JS/CSS) while the old version keeps
// running, and it takes over on the next cold open only.
const CACHE = "patentefacile-pages-v15";
const PRECACHE = ["./","./index.html","./manifest.webmanifest","./main-c8w0k31r.js","./App-ydf93tem.js","./main-9a9nawpw.css"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))),
    ),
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
            if (res.ok && url.origin === self.location.origin) {
              const copy = res.clone();
              caches.open(CACHE).then((cache) => cache.put(event.request, copy));
            }
            return res;
          })
          .catch(() => caches.match(event.request)),
    ),
  );
});
