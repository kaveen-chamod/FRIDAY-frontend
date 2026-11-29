// F.R.I.D.A.Y. Tactical HUD & Dev Studio - Service Worker
const CACHE_NAME = "friday-static-shell-v1";
const STATIC_SHELL_ASSETS = [
  "/",
  "/index.html",
  "/icon.svg",
  "/manifest.webmanifest"
];

// Install: Cache static application shell only
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_SHELL_ASSETS);
    }).then(() => self.skipWaiting())
  );
});

// Activate: Clean up old caches
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch: Strictly bypass API and WebSocket requests.
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // STRICT RULE: Never cache any API requests, tokens, or WebSocket connections
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/ws/") ||
    url.protocol.startsWith("ws") ||
    event.request.headers.has("authorization")
  ) {
    return; // Pass through directly to network
  }

  // Only handle GET requests for static shell assets
  if (event.request.method !== "GET") {
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) {
        return cached;
      }
      return fetch(event.request).then((networkResponse) => {
        // Cache static JS/CSS/Fonts/Images
        if (
          networkResponse &&
          networkResponse.status === 200 &&
          (url.pathname.startsWith("/assets/") || url.pathname.endsWith(".svg") || url.pathname.endsWith(".css"))
        ) {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });
        }
        return networkResponse;
      }).catch(() => {
        // Fallback to offline index for navigations
        if (event.request.mode === "navigate") {
          return caches.match("/index.html");
        }
      });
    })
  );
});
