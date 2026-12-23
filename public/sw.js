/* Doppelgänger service worker.
 *
 * Goals (deliberately minimal):
 *  1. Installable PWA (manifest + SW = install prompt on mobile).
 *  2. Instant repeat loads: immutable Next static assets are cache-first.
 *  3. Offline study: navigations are network-first with a cached fallback, so
 *     a previously visited page (e.g. /study) still opens offline — the review
 *     UI then serves cards from its last render and queues grades locally.
 *
 * NOT cached: API routes, server actions, auth — anything dynamic goes to the
 * network untouched (and fails offline, where the UI has its own fallbacks).
 */

// Cache names carry the Next build id, stamped by scripts/inject-sw-buildid.mjs
// (npm postbuild). Every deploy therefore gets fresh cache
// names and the activate handler below drops the previous build's caches —
// hashed _next/static assets are immutable and would otherwise accumulate in
// the user's storage forever. Do not hand-edit the version suffixes.
const STATIC_CACHE = "sb-static-Ptmm4q9YPH5svoUS-pJjD";
const PAGE_CACHE = "sb-pages-Ptmm4q9YPH5svoUS-pJjD";

const OFFLINE_PAGE = "/offline.html";

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(STATIC_CACHE).then((cache) => cache.add(OFFLINE_PAGE)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([STATIC_CACHE, PAGE_CACHE]);
      for (const key of await caches.keys()) {
        if (!keep.has(key)) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept data/API traffic — correctness over offline coverage.
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/auth/") ||
    url.searchParams.has("_rsc") // RSC payload fetches — let the router handle them
  ) {
    return;
  }

  // Hashed build assets + icons: immutable, cache-first.
  if (url.pathname.startsWith("/_next/static/") || /\.(png|ico|svg|webmanifest)$/.test(url.pathname)) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(req);
        if (cached) return cached;
        const res = await fetch(req);
        if (res.ok) {
          const cache = await caches.open(STATIC_CACHE);
          cache.put(req, res.clone());
        }
        return res;
      })(),
    );
    return;
  }

  // Page navigations: network-first (always fresh online). Offline, the copy of
  // that page; the installed app starts at "/", which only leads on to Home. A
  // page that was never kept gets one that says so and lists those that were.
  if (req.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(req);
          if (res.ok) {
            const cache = await caches.open(PAGE_CACHE);
            cache.put(req, res.clone());
          }
          return res;
        } catch {
          const cached = await caches.match(req);
          const home = url.pathname === "/" ? await caches.match("/home") : undefined;
          return cached ?? home ?? (await caches.match(OFFLINE_PAGE)) ?? Response.error();
        }
      })(),
    );
  }
});

// The evening check-in reminder (src/modules/home/lib/push.ts).
self.addEventListener("push", (event) => {
  let note = {};
  try {
    note = event.data ? event.data.json() : {};
  } catch {
    // Shown with its defaults: iPhones drop a subscription that stays silent.
  }
  event.waitUntil(
    self.registration.showNotification(note.title || "Doppelgänger", {
      body: note.body,
      icon: "/icons/app-192-mix-dark.png",
      tag: "check-in",
      data: { url: note.url || "/home" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/home", self.location.origin);
  event.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      if (open.length === 0) return self.clients.openWindow(url.href);
      const client = await open[0].focus();
      // Only a page this worker controls can be navigated.
      return client.navigate(url.href).catch(() => self.clients.openWindow(url.href));
    })(),
  );
});
