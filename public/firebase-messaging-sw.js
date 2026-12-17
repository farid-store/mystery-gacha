/* Golden Break Capital - Web Push Service Worker (FCM Data + Notification Payloads) */

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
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
