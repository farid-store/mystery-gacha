/* Golden Break Capital - Web Push Service Worker (FCM Data + Notification Payloads) */

const GBC_PWA_CACHE = "gbc-pwa-static-v1";
const GBC_OFFLINE_URL = new URL("/offline.html", self.location.origin).href;
const GBC_PRECACHE_URLS = [
  "/offline.html",
  "/manifest.json",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/maskable-192.svg",
  "/icons/maskable-512.svg",
  "/icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(GBC_PWA_CACHE);
      await cache.addAll(GBC_PRECACHE_URLS);
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames
          .filter((name) => name.startsWith("gbc-pwa-static-") && name !== GBC_PWA_CACHE)
          .map((name) => caches.delete(name))
      );
      await self.clients.claim();
    })()
  );
});

function isPublicStaticAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.json" ||
    url.pathname === "/offline.html"
  );
}

// Only public, versioned framework assets and public app icons are cached.
// API requests, authenticated page responses, user content, and trading data
// deliberately stay network-only.
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || request.headers.has("authorization")) return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate" && !url.pathname.startsWith("/api/")) {
    event.respondWith(
      (async () => {
        try {
          return await fetch(request);
        } catch {
          const offlinePage = await caches.match(GBC_OFFLINE_URL);
          return (
            offlinePage ||
            new Response(
              "<!doctype html><html lang=\"id\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Offline · Golden Break</title><body style=\"background:#070a10;color:#e9edf5;font:16px sans-serif;padding:2rem\"><h1>Anda sedang offline</h1><p>Hubungkan kembali ke internet untuk membuka Golden Break Capital.</p></body></html>",
              { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
            )
          );
        }
      })()
    );
    return;
  }

  if (!isPublicStaticAsset(url)) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(GBC_PWA_CACHE);
      const cached = await cache.match(request);
      if (cached) return cached;

      try {
        const response = await fetch(request);
        const cacheControl = response.headers.get("cache-control") || "";
        if (
          response.ok &&
          response.type === "basic" &&
          !/\b(private|no-store)\b/i.test(cacheControl)
        ) {
          await cache.put(request, response.clone());
        }
        return response;
      } catch {
        return cached || Response.error();
      }
    })()
  );
});

function readPayload(event) {
  if (!event.data) return {};
  const raw = event.data.text();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {
      data: {
        title: "Golden Break Capital",
        body: raw,
      },
    };
  }
}

function safeInternalUrl(rawUrl) {
  try {
    const url = new URL(typeof rawUrl === "string" && rawUrl ? rawUrl : "/", self.location.origin);
    return url.origin === self.location.origin ? url.href : new URL("/", self.location.origin).href;
  } catch {
    return new URL("/", self.location.origin).href;
  }
}

self.addEventListener("push", (event) => {
  const payload = readPayload(event);
  const data = payload.data && typeof payload.data === "object" ? payload.data : {};
  const notification =
    payload.notification && typeof payload.notification === "object"
      ? payload.notification
      : {};
  const notificationData =
    notification.data && typeof notification.data === "object"
      ? notification.data
      : {};

  const title =
    data.title ||
    notification.title ||
    payload.title ||
    "Golden Break Capital · VIP Signal";
  const body =
    data.body ||
    notification.body ||
    payload.body ||
    "Ada update sinyal baru. Buka portal untuk melihat detail.";
  const targetUrl = safeInternalUrl(data.url || notificationData.url || payload.url);
  const tag = data.tag || notification.tag || payload.tag || "gbc-vip-signal";

  const showPromise = self.registration
    .showNotification(title, {
      body,
      tag,
      renotify: true,
      icon: notification.icon || data.icon || "/icons/icon-192.png",
      badge: notification.badge || data.badge || "/icons/icon-192.png",
      data: { url: targetUrl },
    })
    .catch((error) => {
      console.error("[GBC Push] Gagal menampilkan notifikasi:", error);
    });

  event.waitUntil(showPromise);
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = safeInternalUrl(
    event.notification.data && event.notification.data.url
  );

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ("focus" in client) {
            client.navigate(targetUrl).catch(() => {});
            return client.focus();
          }
        }
        return self.clients.openWindow
          ? self.clients.openWindow(targetUrl)
          : undefined;
      })
  );
});
