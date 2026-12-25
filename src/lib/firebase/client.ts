import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getMessaging, getToken, isSupported } from "firebase/messaging";

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export const app = getApps().length ? getApp() : initializeApp(config);
export const auth = getAuth(app);

function waitForServiceWorkerActive(reg: ServiceWorkerRegistration): Promise<void> {
  if (reg.active) return Promise.resolve();
  const worker = reg.installing || reg.waiting;
  if (!worker) return Promise.resolve();

  return new Promise((resolve) => {
    const onStateChange = () => {
      if (worker.state === "activated") {
        worker.removeEventListener("statechange", onStateChange);
        resolve();
      }
    };
    worker.addEventListener("statechange", onStateChange);
  });
}

function getServiceWorkerUrl(): string {
  const swParams = new URLSearchParams({
    apiKey: config.apiKey || "",
    authDomain: config.authDomain || "",
    projectId: config.projectId || "",
    storageBucket: config.storageBucket || "",
    messagingSenderId: config.messagingSenderId || "",
    appId: config.appId || "",
  });
  return `/firebase-messaging-sw.js?${swParams.toString()}`;
}

export async function registerAppServiceWorker(): Promise<ServiceWorkerRegistration> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    throw new Error("Service Worker tidak didukung browser ini.");
  }

  const registration = await navigator.serviceWorker.register(getServiceWorkerUrl(), {
    scope: "/",
  });
  await waitForServiceWorkerActive(registration);
  await navigator.serviceWorker.ready;
  return registration;
}

export async function requestVipFcmToken(): Promise<string | null> {
  if (typeof window === "undefined") return null;

  const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true;

  if (isIos && !isStandalone) {
    throw new Error(
      "Di iPhone/iPad, tambahkan dulu web ke Home Screen lewat Safari lalu buka dari Home Screen sebelum mengaktifkan Push Notif VIP."
    );
  }

  const supported = await isSupported().catch(() => false);
  if (!supported || !("serviceWorker" in navigator) || !("Notification" in window)) {
    return null;
  }

  const perm = await Notification.requestPermission();
  if (perm !== "granted") return null;

  const registration = await registerAppServiceWorker();

  const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
  if (!vapidKey) {
    throw new Error("NEXT_PUBLIC_FIREBASE_VAPID_KEY belum dikonfigurasi.");
  }

  const messaging = getMessaging(app);
  const token = await getToken(messaging, {
    vapidKey,
    serviceWorkerRegistration: registration,
  });

  return token || null;
}
