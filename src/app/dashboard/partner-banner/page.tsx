"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/lib/auth/useAdmin";
import { apiFetch } from "@/lib/api";

type Settings = { enabled: boolean; imageUrl: string; targetUrl: string; imageAlt: string };

const EMPTY: Settings = { enabled: false, imageUrl: "https://ma.valetax.com/api.user.marketing.common.getImage?id=1e4362b2-1e61-41b3-b250-8718c928bb99", targetUrl: "", imageAlt: "Banner partner Golden Break Capital" };

export default function PartnerBannerAdminPage() {
  const a = useAdmin();
  const user = a.status === "admin" ? a.user : null;
  const [settings, setSettings] = useState<Settings>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (!user) return;
    apiFetch<{ settings: Settings }>(user, "/api/admin/partner-banner")
      .then((d) => setSettings({ ...EMPTY, ...d.settings }))
      .catch((e) => setMsg((e as Error).message));
  }, [user]);

  function update<K extends keyof Settings>(key: K, value: Settings[K]) {
    setSettings((current) => ({ ...current, [key]: value }));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setBusy(true); setMsg("");
    try {
      await apiFetch(user, "/api/admin/partner-banner", {
        method: "PUT",
        body: JSON.stringify(settings),
      });
      setMsg("Pengaturan banner berhasil disimpan.");
    } catch (err) {
      setMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (a.status === "loading") return <p className="muted">Memeriksa akses...</p>;
  if (a.status === "anon") return <p className="muted">Silakan masuk terlebih dahulu.</p>;
  if (a.status === "denied") return <div className="card"><h3>Akses ditolak</h3></div>;
  if (a.status === "error") return <p className="muted">Error: {a.message}</p>;

  return (
    <div className="stack">
      <div className="row space">
        <div><h1>Banner Partner</h1><p className="small">Atur materi iklan homepage tanpa mengubah kode website.</p></div>
        <Link href="/dashboard" className="btn">← Dashboard</Link>
      </div>

      <form className="card stack" onSubmit={save}>
        <label className="row">
          <input type="checkbox" checked={settings.enabled} onChange={(e) => update("enabled", e.target.checked)} />
          Tampilkan banner di homepage
        </label>
        <label className="field">URL gambar banner
          <input type="url" value={settings.imageUrl} onChange={(e) => update("imageUrl", e.target.value)} placeholder="https://domain.com/banner.jpg" />
        </label>
        <label className="field">URL affiliate / tujuan klik
          <input type="url" value={settings.targetUrl} onChange={(e) => update("targetUrl", e.target.value)} placeholder="https://partner.com/register?ref=..." />
        </label>
        <label className="field">Alt text gambar
          <input value={settings.imageAlt} maxLength={160} onChange={(e) => update("imageAlt", e.target.value)} placeholder="Banner partner" />
        </label>

        <div className="stack">
          <b>Preview banner · mengikuti rasio asli gambar</b>
          <div style={{ width: "min(100%, 680px)", minHeight: 100, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", borderRadius: 12, border: "1px solid var(--line)", background: "var(--panel-2)" }}>
            {settings.imageUrl ? <img src={settings.imageUrl} alt={settings.imageAlt} style={{ display: "block", width: "100%", height: "auto", maxHeight: 320, objectFit: "contain" }} /> : <div style={{ height: "100%", display: "grid", placeItems: "center", color: "var(--muted)" }}>Preview banner akan tampil di sini</div>}
          </div>
          <p className="small">Ukuran banner mengikuti rasio asli gambar (landscape, square, atau portrait) dan dibatasi agar tidak memotong konten.</p>
        </div>

        <div className="row">
          <button className="btn btn-primary" disabled={busy}>{busy ? "Menyimpan..." : "Simpan Pengaturan"}</button>
          {msg && <span className="small">{msg}</span>}
        </div>
      </form>
    </div>
  );
}
