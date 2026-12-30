// PatenteFacile service worker: the app shell and hashed assets
// are cached so the installed PWA opens instantly and lessons
// already fetched keep working on a weak connection. Actions
// (POST /actions) always go to the network — progress is never
// served stale from a cache.
//
// Forced upgrade (29-12-2026, v41 — Amr: «لم يتم الاصلاح»
// after v40): the page-side guard could not rescue a phone
// pinned to an old bundle, because the new guard code only
// runs once the new bundle loads, and the old bundle never
// activated/reloaded. The rescue therefore lives HERE, in
// the one file the browser fetches for update checks no
// matter which bundle is running (the old guard's
// registration.update(), navigation checks, periodic checks):
//   1. Install precaches the COMPLETE new shell first
//      (cache:"reload", bypassing GitHub Pages max-age=600),
//      so activation can never serve a half-arrived deploy
//      (the 28-12 blank-beige lesson).
//   2. skipWaiting immediately — no waiting for every client
//      to close, which a resumed iOS PWA may never do.
//   3. Activate deletes every old cache, claims clients, and
//      on an UPGRADE (an old cache existed) navigates each
//      window client once onto the fresh shell. Activate
//      fires once per worker version, so this cannot loop.
//      Account/session/progress (localStorage + server) are
//      untouched; only Cache Storage is cleared.
const CACHE = "patentefacile-pages-v56";
const PRECACHE = ["./","./index.html","./manifest.webmanifest","./main-pej9wmgy.js","./opening-examples-data-rc8sya7q.js","./App-gnnd9bg1.js","./main-c49pqyy7.css"];

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    void self.skipWaiting();
  }
});

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE.map((u) => new Request(u, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      const isUpgrade = keys.some((k) => k !== CACHE);
      await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
      // 1000-user rule: cap the cache; oldest entries go first
      // so hashed assets cannot grow it without bound.
      const cache = await caches.open(CACHE);
      const entries = await cache.keys();
      for (const req of entries.slice(0, Math.max(0, entries.length - 300)))
        await cache.delete(req);
      await self.clients.claim();
      if (isUpgrade) {
        const clients = await self.clients.matchAll({ type: "window" });
        await Promise.all(
          clients.map((client) =>
            client.navigate(client.url).catch(() => null),
          ),
        );
      }
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.pathname.endsWith("/actions")) return;
  if (event.request.mode === "navigate") {
    // Warm open must not wait on the network (v51, Amr:
    // «التطبيق بقى بيفتح في وقت اطول»): serve the cached shell
    // immediately and revalidate in the background. A new
    // version still lands through the update check above —
    // install precaches the complete shell, skipWaiting, and
    // activate navigates clients once — so cache-first here
    // cannot pin the phone to an old bundle beyond one open.
    const revalidate = fetch(event.request, { cache: "no-cache" })
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          void caches.open(CACHE).then((cache) => cache.put("./index.html", copy));
        }
        return res;
      })
      .catch(() => null);
    event.waitUntil(revalidate);
    event.respondWith(
      caches
        .match("./index.html")
        .then((hit) => hit ?? revalidate.then((res) => res ?? caches.match("./"))),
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
