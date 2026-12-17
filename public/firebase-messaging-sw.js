/* Golden Break Capital - Web Push Service Worker (FCM Data Payload) */

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {
      data: {
        title: "Golden Break Capital",
        body: event.data ? event.data.text() : "Update sinyal VIP baru.",
      },
    };
  }

  const data = payload.data || payload.notification || payload || {};
  const title = data.title || "Golden Break Capital · VIP Signal";
  const body = data.body || "Ada update sinyal baru. Buka portal untuk melihat detail.";
  const url = data.url || "/";
  const tag = data.tag || "gbc-vip-signal";

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag,
      renotify: true,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/";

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
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
