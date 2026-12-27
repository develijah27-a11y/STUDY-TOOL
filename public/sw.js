/**
 * SomaUG Academic PWA Service Worker
 * Version: somaug-v1.0.6
 * Provides reliable mobile PWA launch, safe static caching, and offline fallback.
 *
 * SECURITY INVARIANT:
 * This service worker NEVER caches private document binary chunks (/api/documents/.../encrypted-chunks/...)
 * or authenticated wallet transactions in CacheStorage. Encrypted chunks reside strictly
 * within IndexedDB, governed by authenticated Offline Licenses.
 */

const CACHE_NAME_SHELL = "somaug-shell-v6";
const CACHE_NAME_STATIC = "somaug-static-v6";

const PRECACHE_URLS = [
  "/offline.html",
  "/icon-192.png",
  "/icon-512.png",
  "/student/offline",
  "/student/revision",
  "/student/progress",
  "/student/courses",
];

// URLs that must NEVER be touched by CacheStorage
const EXCLUDED_PATTERNS = [
  /\/manifest\.json$/,
  /\/sw\.js$/,
  /\/api\//,
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME_SHELL).then((cache) => {
      return cache.addAll(PRECACHE_URLS).catch((err) => {
        console.warn("Precache partial warning:", err);
      });
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter(
            (name) => name !== CACHE_NAME_SHELL && name !== CACHE_NAME_STATIC
          )
          .map((name) => caches.delete(name))
      );
    })
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") {
    return;
  }

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Only handle same-origin requests
  if (url.origin !== self.location.origin) {
    return;
  }

  // Strictly bypass API routes, manifest, and sw.js
  for (const pattern of EXCLUDED_PATTERNS) {
    if (pattern.test(url.pathname)) {
      return;
    }
  }

  // Immutable hashed Next.js static assets: Cache-First
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        if (cachedResponse) return cachedResponse;

        return fetch(request)
          .then((networkResponse) => {
            if (
              !networkResponse ||
              networkResponse.status !== 200 ||
              networkResponse.type !== "basic"
            ) {
              return networkResponse;
            }
            const responseToCache = networkResponse.clone();
            caches.open(CACHE_NAME_STATIC).then((cache) => {
              cache.put(request, responseToCache);
            });
            return networkResponse;
          })
          .catch(() => new Response("", { status: 408, statusText: "Offline" }));
      })
    );
    return;
  }

  // HTML Navigation: Always Network-First so online users never get falsely sent to offline.html
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const networkResponse = await fetch(request);
          if (networkResponse && networkResponse.status === 200 && !networkResponse.redirected) {
            const responseToCache = networkResponse.clone();
            caches.open(CACHE_NAME_SHELL).then((cache) => {
              cache.put(request, responseToCache);
            });
          }
          return networkResponse;
        } catch {
          const cached = await caches.match(request);
          if (cached) return cached;

          // If opening any downloaded document reader offline, reuse any cached /student/read/ or /student/offline shell
          if (url.pathname.startsWith("/student/read/")) {
            const shellCache = await caches.open(CACHE_NAME_SHELL);
            const keys = await shellCache.keys();
            const readerMatch = keys.find((k) => new URL(k.url).pathname.startsWith("/student/read/"));
            if (readerMatch) {
              const readerShell = await shellCache.match(readerMatch);
              if (readerShell) return readerShell;
            }
            const offlineLibrary = await shellCache.match("/student/offline");
            if (offlineLibrary) return offlineLibrary;
          }

          if (url.pathname.startsWith("/student/")) {
            const offlineLibrary = await caches.match("/student/offline");
            if (offlineLibrary) return offlineLibrary;
          }

          const offlinePage = await caches.match("/offline.html");
          if (offlinePage) return offlinePage;

          return new Response(
            "<html><body style='font-family:sans-serif;padding:24px'><h1>Offline</h1><p>Please check your internet connection and reopen the app.</p></body></html>",
            { headers: { "Content-Type": "text/html" } }
          );
        }
      })()
    );
    return;
  }
});
