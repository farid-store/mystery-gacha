"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/lib/auth/useAdmin";
import { apiFetch, formatDate } from "@/lib/api";

type Doc = { id: string; title: string; description?: string; tier: "starter" | "advance"; pageCount: number; size: number; active: boolean; createdAt: string };
type Settings = { advancePrice: number; qrisMid: string; qrisMerchant: string; city: string; postal: string; qrisConfigured: boolean };

export default function AdminPdfPage() {
  const a = useAdmin();
  const user = a.status === "admin" ? a.user : null;
  const [items, setItems] = useState<Doc[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [tier, setTier] = useState<"starter" | "advance">("starter");
  const [file, setFile] = useState<File | null>(null);
  const [settings, setSettings] = useState<Settings>({ advancePrice: 100000, qrisMid: "", qrisMerchant: "", city: "Pekanbaru", postal: "28294", qrisConfigured: false });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const [docs, cfg] = await Promise.all([
        apiFetch<{ items: Doc[] }>(user, "/api/admin/pdf/documents"),
        apiFetch<Settings>(user, "/api/admin/pdf/settings"),
      ]);
      setItems(docs.items); setSettings(cfg);
    } catch (e) { setMessage((e as Error).message); }
  }, [user]);
  useEffect(() => { load(); }, [load]);

  async function upload() {
    if (!user || !file || !title.trim()) return setMessage("Judul dan file PDF wajib diisi.");
    setBusy(true); setMessage("");
    try {
      const token = await user.getIdToken();
      const body = new FormData(); body.set("file", file); body.set("title", title); body.set("description", description); body.set("tier", tier);
      const res = await fetch("/api/admin/pdf/documents", { method: "POST", headers: { Authorization: "Bearer " + token }, body });
      if (!res.ok) throw new Error(await res.text());
      setTitle(""); setDescription(""); setFile(null);
      const picker = document.getElementById("pdf-upload") as HTMLInputElement | null; if (picker) picker.value = "";
      setMessage("PDF berhasil diunggah ke penyimpanan privat."); await load();
    } catch (e) { setMessage((e as Error).message); } finally { setBusy(false); }
  }

  async function saveSettings() {
    if (!user) return;
    setBusy(true); setMessage("");
    try {
      await apiFetch(user, "/api/admin/pdf/settings", { method: "POST", body: JSON.stringify(settings) });
      setMessage("Pengaturan harga dan QRIS berhasil disimpan."); await load();
    } catch (e) { setMessage((e as Error).message); } finally { setBusy(false); }
  }

  async function remove(id: string) {
    if (!user || !window.confirm("Hapus dokumen PDF ini?")) return;
    try { await apiFetch(user, "/api/admin/pdf/documents", { method: "DELETE", body: JSON.stringify({ id }) }); await load(); }
    catch (e) { setMessage((e as Error).message); }
  }

  if (a.status === "loading") return <p className="muted">Memeriksa akses...</p>;
  if (a.status === "anon") return <p className="muted">Silakan masuk terlebih dahulu.</p>;
  if (a.status === "denied") return <div className="card"><h3>Akses ditolak</h3></div>;
  if (a.status === "error") return <p className="muted">Error: {a.message}</p>;

  return <div className="stack">
    <div className="row space"><h1>PDF Module</h1><Link href="/dashboard" className="btn">← Dashboard</Link></div>
    <div className="card stack">
      <h3>Pengaturan PDF Advance</h3>
      <label className="field">Harga (Rupiah)<input type="number" min="1000" step="1000" value={settings.advancePrice} onChange={e => setSettings({ ...settings, advancePrice: Number(e.target.value) })} /></label>
      <label className="field">QRIS MID<input value={settings.qrisMid} onChange={e => setSettings({ ...settings, qrisMid: e.target.value })} maxLength={32} /></label>
      <label className="field">Nama merchant<input value={settings.qrisMerchant} onChange={e => setSettings({ ...settings, qrisMerchant: e.target.value })} maxLength={25} /></label>
      <div className="grid">
        <label className="field">Kota<input value={settings.city} onChange={e => setSettings({ ...settings, city: e.target.value })} maxLength={15} /></label>
        <label className="field">Kode pos<input value={settings.postal} onChange={e => setSettings({ ...settings, postal: e.target.value })} maxLength={10} /></label>
      </div>
      <p className="small">Data MID dan merchant hanya disimpan di server. QRIS Advance menggunakan rumus buildQRIS dari premium-app.</p>
      <button className="btn btn-primary" disabled={busy} onClick={saveSettings}>Simpan pengaturan</button>
    </div>
    <div className="card stack">
      <h3>Unggah dokumen</h3>
      <label className="field">Judul<input value={title} maxLength={120} onChange={e => setTitle(e.target.value)} /></label>
      <label className="field">Deskripsi<textarea rows={3} maxLength={1000} value={description} onChange={e => setDescription(e.target.value)} /></label>
      <label className="field">Kategori<select value={tier} onChange={e => setTier(e.target.value as "starter" | "advance")}><option value="starter">Starter — VIP terverifikasi partner</option><option value="advance">Advance — pembayaran</option></select></label>
      <label className="field">File PDF (maksimal 20 MB)<input id="pdf-upload" type="file" accept="application/pdf,.pdf" onChange={e => setFile(e.target.files?.[0] ?? null)} /></label>
      <button className="btn btn-primary" disabled={busy || !file || !title.trim()} onClick={upload}>{busy ? "Memproses..." : "Unggah PDF"}</button>
      {message && <p className="small">{message}</p>}
    </div>
    <div className="card stack">
      <h3>Dokumen tersimpan ({items.length})</h3>
      {items.length === 0 && <p className="muted">Belum ada dokumen.</p>}
      {items.map(d => <div className="row space" key={d.id}><div><b>{d.title}</b><p className="small">{d.tier.toUpperCase()} · {d.pageCount} halaman · {Math.ceil(d.size / 1024)} KB · {formatDate(d.createdAt)}</p></div><button className="btn btn-danger btn-sm" onClick={() => remove(d.id)}>Hapus</button></div>)}
    </div>
  </div>;
}
