// PatenteFacile service worker (GitHub Pages copy), generated
// by scripts/build-pages.mjs from scripts/pages-sw.mjs.
// Do not edit the generated file; edit the template.
const CACHE = "patentefacile-pages-v99-29006cce";
const RUNTIME = "patentefacile-runtime-v1";
const PRECACHE = ["./","./index.html","./manifest.webmanifest","./main-b635mj8n.js","./opening-examples-data-2r5223a0.js","./App-yf3kdyyb.js","./chunk-f-ek0qj0xr.js","./chunk-7-yqz11wrq.js","./chunk-8-zkcyg1c7.js","./chunk-9-j4cv6yzv.js","./chunk-a-stq649qg.js","./chunk-b-newee45f.js","./chunk-c-3abttfmh.js","./chunk-d-4wx1ndjm.js","./chunk-e-wqs78c5r.js","./chunk-0-4rt65zv8.js","./chunk-1-svt50y30.js","./chunk-2-0c6p1k6p.js","./chunk-3-1e0npqj6.js","./chunk-4-s0ze0052.js","./chunk-5-62p2angj.js","./chunk-6-4vp4rz1p.js","./main-2yqczv0j.css"];
const CRITICAL = new Set(["./","./index.html","./main-b635mj8n.js","./opening-examples-data-2r5223a0.js","./App-yf3kdyyb.js","./chunk-f-ek0qj0xr.js","./chunk-7-yqz11wrq.js","./chunk-8-zkcyg1c7.js","./chunk-9-j4cv6yzv.js","./chunk-a-stq649qg.js","./chunk-b-newee45f.js","./chunk-c-3abttfmh.js","./chunk-d-4wx1ndjm.js","./chunk-e-wqs78c5r.js","./chunk-0-4rt65zv8.js","./chunk-1-svt50y30.js","./chunk-2-0c6p1k6p.js","./chunk-3-1e0npqj6.js","./chunk-4-s0ze0052.js","./chunk-5-62p2angj.js","./chunk-6-4vp4rz1p.js","./main-2yqczv0j.css"]);
const RUNTIME_MAX_ENTRIES = 800;
const NETWORK_FIRST_TIMEOUT_MS = 3500;
const SCOPE_PATH = new URL(self.registration.scope).pathname;
let putsSinceTrim = 0;
let trimInFlight = null;

self.addEventListener("message", (event) => {
  if (!event.data) return;
  if (event.data.type === "SKIP_WAITING") void self.skipWaiting();
  if (event.data.type === "GET_VERSION" && event.ports && event.ports[0]) {
    event.ports[0].postMessage({ type: "VERSION", cache: CACHE });
  }
});

function isCacheable(res) {
  return Boolean(res) && res.status === 200 && res.type === "basic";
}

// A deploy race can answer a JS/CSS/JSON/image request with an
// HTML error page; caching that poisons the shell. Refuse it.
function hasPlausibleType(url, res) {
  const type = (res.headers.get("content-type") || "").toLowerCase();
  if (!type) return true;
  const path = url.pathname.toLowerCase();
  if (/\.(?:js|css|json|png|jpg|jpeg|webp|svg|webmanifest)$/.test(path)) {
    return !type.includes("text/html");
  }
  return true;
}

function normalizedKey(request) {
  const url = new URL(request.url);
  url.search = "";
  url.hash = "";
  return url.href;
}

async function putQuietly(cache, key, res) {
  try {
    await cache.put(key, res);
  } catch {
    // Quota or Vary:* — caching is best-effort, never fatal.
  }
}

function trimRuntime() {
  if (trimInFlight) return trimInFlight;
  trimInFlight = (async () => {
    try {
      const cache = await caches.open(RUNTIME);
      const keys = await cache.keys();
      let excess = keys.length - RUNTIME_MAX_ENTRIES;
      // Oldest first (insertion order); chapter-data is the
      // lesson itself and is never evicted by the cap. The
      // shell cache is separate and is never trimmed at all.
      for (const req of keys) {
        if (excess <= 0) break;
        if (new URL(req.url).pathname.includes("/chapter-data/")) continue;
        if (await cache.delete(req)) excess -= 1;
      }
    } catch {
      // Trimming must never break a fetch or activation.
    } finally {
      trimInFlight = null;
    }
  })();
  return trimInFlight;
}

async function putRuntime(request, res) {
  const cache = await caches.open(RUNTIME);
  await putQuietly(cache, normalizedKey(request), res);
  putsSinceTrim += 1;
  // Enforce the cap during runtime, not only on activate:
  // every 20 puts bounds overshoot to a small batch while
  // avoiding a keys() scan on every image.
  if (putsSinceTrim >= 20) {
    putsSinceTrim = 0;
    await trimRuntime();
  }
}

async function matchLegacy(request) {
  // One previous shell generation is kept on activate so a
  // still-running old bundle can lazy-load hashed chunks that
  // the new deploy no longer ships.
  const keys = await caches.keys();
  for (const key of keys) {
    if (!key.startsWith("patentefacile-") || key === CACHE || key === RUNTIME) continue;
    const hit = await caches.open(key).then((c) => c.match(request, { ignoreSearch: true }));
    if (hit) return hit;
  }
  return undefined;
}

async function matchOwn(request, { legacy = false } = {}) {
  const shell = await caches.open(CACHE);
  const shellHit = await shell.match(request, { ignoreSearch: true });
  if (shellHit) return shellHit;
  const runtime = await caches.open(RUNTIME);
  const runtimeHit = await runtime.match(request, { ignoreSearch: true });
  if (runtimeHit) return runtimeHit;
  return legacy ? matchLegacy(request) : undefined;
}

function offlineResponse() {
  return new Response("PatenteFacile: offline and not cached yet.", {
    status: 503,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // Individual fetch+put, never addAll: one optional file
      // failing must not kill the update. cache:"reload"
      // bypasses the Pages max-age=600 HTTP cache so the new
      // shell is the published shell, not a stale copy.
      const results = await Promise.allSettled(
        PRECACHE.map(async (entry) => {
          const res = await fetch(new Request(entry, { cache: "reload" }));
          const url = new URL(entry, self.registration.scope);
          if (!isCacheable(res) || !hasPlausibleType(url, res)) {
            throw new Error(entry + " -> " + (res && res.status));
          }
          await cache.put(entry, res);
        }),
      );
      const criticalFailures = PRECACHE.filter(
        (entry, i) => results[i].status === "rejected" && CRITICAL.has(entry),
      );
      if (criticalFailures.length) {
        // Incomplete shell: do not activate. The old worker
        // keeps serving; the next update check retries, and
        // entries already stored make the retry cheap.
        throw new Error("precache incomplete: " + criticalFailures.join(", "));
      }
      // No skipWaiting here: the page activates a waiting
      // worker only outside a lesson (main.tsx), so an update
      // can never take control mid-lesson.
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      const previousShells = keys.filter(
        (k) =>
          k.startsWith("patentefacile-") &&
          k !== CACHE &&
          k !== RUNTIME &&
          !k.startsWith("patentefacile-runtime-"),
      );
      // Keep exactly one previous shell generation for the
      // still-running old bundle; delete older ones and any
      // superseded runtime caches. Never touch other apps'
      // caches on this shared origin, and never navigate
      // clients here — the page reloads once, lesson-aware.
      const keep = previousShells[previousShells.length - 1];
      await Promise.all(
        keys
          .filter(
            (k) =>
              k.startsWith("patentefacile-") && k !== CACHE && k !== RUNTIME && k !== keep,
          )
          .map((k) => caches.delete(k)),
      );
      await trimRuntime();
      await self.clients.claim();
    })(),
  );
});

function isHashedAsset(pathname) {
  const name = pathname.split("/").pop() || "";
  return /-[a-z0-9]{8}\.[a-z0-9]+$/i.test(name) || /^[0-9a-f]{16}-/i.test(name);
}

async function cacheFirst(request, background) {
  const hit = await matchOwn(request, { legacy: true });
  if (hit) return hit;
  const res = await fetch(request);
  if (isCacheable(res) && hasPlausibleType(new URL(request.url), res)) {
    background.push(putRuntime(request, res.clone()));
  }
  return res;
}

async function networkFirst(request, background) {
  const cached = await matchOwn(request);
  const network = (async () => {
    const res = await fetch(request, { cache: "no-cache" });
    if (isCacheable(res) && hasPlausibleType(new URL(request.url), res)) {
      await putRuntime(request, res.clone());
      return res;
    }
    // Error or poisoned response: prefer the cached copy.
    return cached ?? (res.ok ? res : null);
  })();
  background.push(network.then(() => undefined, () => undefined));
  if (!cached) {
    const res = await network.catch(() => null);
    return res ?? offlineResponse();
  }
  // Cached copy exists: give the network a bounded chance to
  // be fresher, then open from cache; the fetch keeps running
  // in the background and updates the cache for next time.
  const winner = await Promise.race([
    network.catch(() => null),
    new Promise((resolve) => setTimeout(() => resolve(null), NETWORK_FIRST_TIMEOUT_MS)),
  ]);
  return winner ?? cached;
}

async function navigation(request, background) {
  const url = new URL(request.url);
  const isShell =
    url.pathname === SCOPE_PATH || url.pathname === SCOPE_PATH + "index.html";
  if (!isShell) return networkFirst(request, background);
  // Coherent shell: serve the precached index that belongs to
  // this worker version. A newer shell arrives only through
  // install precache + activation, never by overwriting the
  // cached index under a running old bundle.
  const shell = await caches.open(CACHE);
  const hit =
    (await shell.match("./index.html", { ignoreSearch: true })) ??
    (await shell.match("./", { ignoreSearch: true }));
  if (hit) return hit;
  const res = await fetch(request, { cache: "no-cache" }).catch(() => null);
  if (res && isCacheable(res)) {
    background.push(putQuietly(shell, "./index.html", res.clone()));
    return res;
  }
  return res ?? offlineResponse();
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || request.headers.has("range")) return;
  const url = new URL(request.url);
  // Same-origin, in-scope only: cross-origin traffic (backend
  // actions, Supabase, fonts) is never intercepted or cached.
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(SCOPE_PATH)) return;
  if (url.pathname.endsWith("/actions")) return;

  const background = [];
  const response = (async () => {
    if (request.mode === "navigate") return navigation(request, background);
    // Hashed assets are immutable: cache-first. Everything
    // unhashed (chapter JSON, manifest, icons, text) can be
    // republished under the same name: network-first.
    if (isHashedAsset(url.pathname)) return cacheFirst(request, background);
    return networkFirst(request, background);
  })();
  event.respondWith(
    response.then(
      (res) => res ?? offlineResponse(),
      () => offlineResponse(),
    ),
  );
  event.waitUntil(
    response
      .then(() => Promise.allSettled(background))
      .then(() => undefined, () => undefined),
  );
});
