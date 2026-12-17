"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";
import { requestVipFcmToken } from "@/lib/firebase/client";

const SNOOZE_KEY = "gb-push-reminder-snooze-until";
const WEEK = 7 * 24 * 60 * 60 * 1000;

export function PushOptInReminder() {
  const { user } = useAuth();
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!user || typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission === "denied") return;
    const until = Number(window.localStorage.getItem(SNOOZE_KEY) || 0);
    if (until > Date.now()) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const status = await apiFetch<{pushEnabled:boolean}>(user, "/api/member/push-token");
        if (!cancelled && !status.pushEnabled && Notification.permission !== "denied") setVisible(true);
      } catch {}
    }, 18000);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [user]);

  function later() {
    window.localStorage.setItem(SNOOZE_KEY, String(Date.now() + WEEK));
    setVisible(false);
  }

  async function enable() {
    if (!user || busy) return;
    setBusy(true); setMessage("");
    try {
      const token = await requestVipFcmToken();
      if (!token) {
        setMessage("Browser belum mendukung push atau izin belum diberikan.");
        return;
      }
      await apiFetch(user, "/api/member/push-token", { method: "POST", body: JSON.stringify({ token }) });
      window.localStorage.removeItem(SNOOZE_KEY);
      setVisible(false);
    } catch (error) {
      setMessage((error as Error).message || "Notifikasi belum berhasil diaktifkan.");
    } finally { setBusy(false); }
  }

  if (!visible) return null;
  return <aside className="gb-push-reminder" role="region" aria-label="Aktifkan notifikasi">
    <button type="button" className="gb-push-reminder-close" onClick={later} aria-label="Tutup pengingat">×</button>
    <b>Jangan lewatkan update penting</b>
    <p>Aktifkan notifikasi untuk menerima informasi reward, event, dan balasan support.</p>
    {message && <p className="gb-push-reminder-error">{message}</p>}
    <div className="row">
      <button type="button" className="btn btn-primary btn-sm" onClick={()=>void enable()} disabled={busy}>{busy ? "Mengaktifkan…" : "Aktifkan Notifikasi"}</button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={later}>Nanti</button>
    </div>
  </aside>;
}
