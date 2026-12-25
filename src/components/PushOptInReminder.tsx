"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";
import { registerAppServiceWorker, requestVipFcmToken } from "@/lib/firebase/client";

const INSTALL_SNOOZE = "gb-pwa-install-snooze-until";
const PUSH_SNOOZE = "gb-push-reminder-snooze-until";
const WEEK = 7 * 24 * 60 * 60 * 1000;

export function PushOptInReminder() {
  const { user } = useAuth();
  const [visible, setVisible] = useState(false);
  const [kind, setKind] = useState<"install" | "push">("install");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [iosHelp, setIosHelp] = useState(false);
  const [installEvent, setInstallEvent] = useState<Event | null>(null);
  const [pushPending, setPushPending] = useState(false);

  useEffect(() => {
    const onInstallPrompt = (event: Event) => { event.preventDefault(); setInstallEvent(event); };
    const onInstalled = () => { setVisible(false); setInstallEvent(null); setPushPending(true); };
    window.addEventListener("beforeinstallprompt", onInstallPrompt);
    window.addEventListener("appinstalled", onInstalled);

    const registerWorker = () => {
      void registerAppServiceWorker().catch((error) => {
        console.warn("[PWA] Service Worker belum dapat didaftarkan:", error);
      });
    };
    if ("serviceWorker" in navigator) {
      registerWorker();
      window.addEventListener("online", registerWorker);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onInstallPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener("online", registerWorker);
    };
  }, []);

  useEffect(() => {
    const onInstallRequest = () => {
      setKind("install");
      setMessage("");
      setIosHelp(false);
      setVisible(true);
      void install();
    };
    window.addEventListener("gb:install-pwa", onInstallRequest);
    return () => window.removeEventListener("gb:install-pwa", onInstallRequest);
  }, [installEvent]);

  useEffect(() => {
    if (!user || typeof window === "undefined") return;
    const standalone = window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone || Number(localStorage.getItem(INSTALL_SNOOZE) || 0) > Date.now()) {
      setPushPending(true);
      return;
    }
    const timer = window.setTimeout(() => { setKind("install"); setVisible(true); }, 22000);
    return () => window.clearTimeout(timer);
  }, [user]);

  useEffect(() => {
    if (!user || !pushPending) return;
    const timer = window.setTimeout(async () => {
      if (Number(localStorage.getItem(PUSH_SNOOZE) || 0) > Date.now()) { setPushPending(false); return; }
      if (!("Notification" in window) || Notification.permission === "denied") { setPushPending(false); return; }
      try {
        const status = await apiFetch<{ pushEnabled: boolean }>(user, "/api/member/push-token");
        if (!status.pushEnabled) { setKind("push"); setVisible(true); }
      } catch {}
      setPushPending(false);
    }, 18000);
    return () => window.clearTimeout(timer);
  }, [user, pushPending]);

  function later() {
    if (kind === "install") {
      localStorage.setItem(INSTALL_SNOOZE, String(Date.now() + WEEK));
      setVisible(false);
      setPushPending(true);
      return;
    }
    localStorage.setItem(PUSH_SNOOZE, String(Date.now() + WEEK));
    setVisible(false);
  }

  async function install() {
    if (!installEvent) {
      const standalone = window.matchMedia("(display-mode: standalone)").matches ||
        (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
      const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent);
      setIosHelp(!standalone && isIos);
      setMessage(
        standalone
          ? "Golden Break sudah terpasang di perangkat ini."
          : isIos
            ? "Untuk memasang di iPhone/iPad, buka situs ini menggunakan Safari."
            : "Gunakan menu browser dan pilih Install aplikasi atau Add to Home Screen bila tersedia."
      );
      return;
    }

    const promptEvent = installEvent as Event & {
      prompt: () => Promise<void>;
      userChoice: Promise<{ outcome: string }>;
    };
    setBusy(true);
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      setInstallEvent(null);
      if (choice.outcome === "accepted") {
        setVisible(false);
        setPushPending(true);
      } else {
        localStorage.setItem(INSTALL_SNOOZE, String(Date.now() + WEEK));
        setVisible(false);
        setPushPending(true);
      }
    } catch {
      setMessage("Prompt instalasi belum tersedia. Coba melalui menu browser.");
    } finally {
      setBusy(false);
    }
  }

  async function enable() {
    if (!user || busy) return;
    setBusy(true); setMessage("");
    try {
      const token = await requestVipFcmToken();
      if (!token) { setMessage("Browser belum mendukung push atau izin belum diberikan."); return; }
      await apiFetch(user, "/api/member/push-token", { method: "POST", body: JSON.stringify({ token }) });
      localStorage.removeItem(PUSH_SNOOZE);
      setVisible(false);
    } catch (error) { setMessage((error as Error).message || "Notifikasi belum berhasil diaktifkan."); }
    finally { setBusy(false); }
  }

  if (!visible) return null;
  return <aside className="gb-push-reminder" role="region" aria-label={kind === "install" ? "Install aplikasi" : "Aktifkan notifikasi"}>
    <button type="button" className="gb-push-reminder-close" onClick={later} aria-label="Tutup pengingat">×</button>
    <b>{kind === "install" ? "Pasang Golden Break" : "Jangan lewatkan aktivitas komunitas"}</b>
    <p>{kind === "install" ? "Tambahkan ke layar utama agar akses lebih cepat dan pengalaman lebih nyaman." : "Aktifkan notifikasi untuk mengetahui komentar, balasan, follower, dan update penting."}</p>
    {message && <p className="gb-push-reminder-error">{message}</p>}
    {iosHelp && <p>Safari: Share → Add to Home Screen → Add.</p>}
    <div className="row">
      {kind === "install" ? <button type="button" className="btn btn-primary btn-sm" onClick={() => void install()} disabled={busy}>{busy ? "Memproses…" : "Install Aplikasi"}</button> : <button type="button" className="btn btn-primary btn-sm" onClick={() => void enable()} disabled={busy}>{busy ? "Mengaktifkan…" : "Aktifkan Notifikasi"}</button>}
      <button type="button" className="btn btn-ghost btn-sm" onClick={later}>Nanti</button>
    </div>
  </aside>;
}
