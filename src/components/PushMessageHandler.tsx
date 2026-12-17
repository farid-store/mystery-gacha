"use client";

import { useEffect } from "react";
import { getMessaging, isSupported, onMessage } from "firebase/messaging";
import { app } from "@/lib/firebase/client";

export function PushMessageHandler() {
  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    let cancelled = false;

    async function listen() {
      try {
        if (!(await isSupported()) || cancelled) return;

        const messaging = getMessaging(app);
        unsubscribe = onMessage(messaging, async (payload) => {
          if (typeof window === "undefined" || Notification.permission !== "granted") {
            return;
          }

          const data = payload.data ?? {};
          const title = payload.notification?.title || data.title || "Golden Break";
          const body = payload.notification?.body || data.body || "Ada notifikasi baru.";
          const rawUrl = data.url || "/";
          const targetUrl = rawUrl.startsWith("/") && !rawUrl.startsWith("//")
            ? rawUrl
            : "/";

          try {
            const registration = await navigator.serviceWorker.ready;
            await registration.showNotification(title, {
              body,
              tag: data.tag || `gb-foreground-${Date.now()}`,
              renotify: true,
              icon: "/icons/icon-192.png",
              badge: "/icons/icon-192.png",
              data: { url: new URL(targetUrl, window.location.origin).href },
            });
          } catch (error) {
            console.error("[Push] Gagal menampilkan notifikasi foreground:", error);
          }
        });
      } catch (error) {
        console.error("[Push] Gagal mengaktifkan listener foreground:", error);
      }
    }

    void listen();
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, []);

  return null;
}
