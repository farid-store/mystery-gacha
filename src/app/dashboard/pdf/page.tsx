"use client";


import { useDialogs } from "@/components/Dialogs";import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/lib/auth/useAdmin";
import { apiFetch, formatDate } from "@/lib/api";

type Doc = { id: string; title: string; description?: string; tier: "starter" | "advance"; pageCount: number; size: number; active: boolean; createdAt: string };
type Settings = { advancePrice: number; qrisTemplate: string; qrisConfigured: boolean };
const DEFAULT_QRIS_TEMPLATE = "00020101021126610014COM.GO-JEK.WWW01189360091436193861990210G6193861990303UMI51440014ID.CO.QRIS.WWW0215ID10253695792100303UMI5204573253033605802ID5919Farid Store, TAMPAN6009PEKANBARU61052829362070703A0163046C26";

export default function AdminPdfPage() {
  const dialogs = useDialogs();
  const a = useAdmin();
  const user = a.status === "admin" ? a.user : null;
  const [items, setItems] = useState<Doc[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [tier, setTier] = useState<"starter" | "advance">("starter");
  const [file, setFile] = useState<File | null>(null);
  const [settings, setSettings] = useState<Settings>({ advancePrice: 100000, qrisTemplate: DEFAULT_QRIS_TEMPLATE, qrisConfigured: true });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editTier, setEditTier] = useState<"starter" | "advance">("starter");
  const [editFile, setEditFile] = useState<File | null>(null);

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

  function beginEdit(d: Doc) { setEditingId(d.id); setEditTitle(d.title); setEditDescription(d.description ?? ""); setEditTier(d.tier); setEditFile(null); setMessage(""); }

  async function saveEdit() {
    if (!user || !editingId || !editTitle.trim()) return setMessage("Judul dokumen wajib diisi.");
    setBusy(true); setMessage("");
    try {
      const token = await user.getIdToken();
      const body = new FormData(); body.set("id", editingId); body.set("title", editTitle); body.set("description", editDescription); body.set("tier", editTier);
      if (editFile) body.set("file", editFile);
      const res = await fetch("/api/admin/pdf/documents", { method: "PUT", headers: { Authorization: "Bearer " + token }, body });
      if (!res.ok) throw new Error(await res.text());
      setEditingId(null); setEditFile(null); setMessage("Dokumen berhasil diperbarui."); await load();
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
    if (!user || !(await dialogs.confirm("Hapus dokumen PDF ini?", {title:"Hapus dokumen", confirmLabel:"Hapus"}))) return;
    try { await apiFetch(user, "/api/admin/pdf/documents", { method: "DELETE", body: JSON.stringify({ id }) }); await load(); }
    catch (e) { setMessage((e as Error).message); }
  }

  if (a.status === "loading") return <p className="muted">Memeriksa akses...</p>;
  if (a.status === "anon") return <p className="muted">Silakan masuk terlebih dahulu.</p>;
  if (a.status === "denied") return <div className="card"><h3>Akses ditolak</h3></div>;
  if (a.status === "error") return <p className="muted">Error: {a.message}</p>;

  return <div className="stack pdf-admin-page">
    <div className="row space"><h1>PDF Module</h1><Link href="/dashboard" className="btn">← Dashboard</Link></div>
    <div className="card stack">
      <h3>Pengaturan PDF Advance</h3>
      <label className="field">Harga (Rupiah)<input type="number" min="1000" step="1000" value={settings.advancePrice} onChange={e => setSettings({ ...settings, advancePrice: Number(e.target.value) })} /></label>
      <label className="field">Payload QRIS Statis<textarea rows={5} value={settings.qrisTemplate} onChange={e => setSettings({ ...settings, qrisTemplate: e.target.value })} placeholder="Tempel seluruh payload QRIS statis di sini" /></label>
      <p className="small">Tempel payload QRIS statis lengkap dari merchant. Server mengubahnya menjadi QRIS dinamis sesuai nominal checkout dan menghitung ulang CRC. Gunakan QRIS statis tanpa nominal.</p>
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
      {items.map(d => <div className="stack" key={d.id}>
        <div className="row space"><div><b>{d.title}</b><p className="small">{d.tier.toUpperCase()} · {d.pageCount} halaman · {Math.ceil(d.size / 1024)} KB · {formatDate(d.createdAt)}</p></div><div className="row"><button className="btn btn-outline btn-sm" onClick={() => beginEdit(d)}>Edit</button><button className="btn btn-danger btn-sm" onClick={() => remove(d.id)}>Hapus</button></div></div>
        {editingId === d.id && <div className="card stack" style={{ background: "var(--panel-2)" }}>
          <h4>Edit dokumen</h4>
          <label className="field">Nama materi<input value={editTitle} maxLength={120} onChange={e => setEditTitle(e.target.value)} /></label>
          <label className="field">Deskripsi<textarea rows={3} maxLength={1000} value={editDescription} onChange={e => setEditDescription(e.target.value)} /></label>
          <label className="field">Kategori<select value={editTier} onChange={e => setEditTier(e.target.value as "starter" | "advance")}><option value="starter">Starter</option><option value="advance">Advance</option></select></label>
          <label className="field">Ganti file PDF (opsional)<input type="file" accept="application/pdf,.pdf" onChange={e => setEditFile(e.target.files?.[0] ?? null)} /></label>
          <p className="small">Kosongkan file jika hanya ingin mengubah nama, deskripsi, atau kategori.</p>
          <div className="row"><button className="btn btn-primary btn-sm" disabled={busy} onClick={saveEdit}>Simpan perubahan</button><button className="btn btn-outline btn-sm" onClick={() => setEditingId(null)}>Batal</button></div>
        </div>}
      </div>)}
    </div>
  </div>;
}
