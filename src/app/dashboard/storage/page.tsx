"use client";


import { useDialogs } from "@/components/Dialogs";import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/lib/auth/useAdmin";

type StorageItem = {
  key: string; title: string; size: number; lastModified: string;
  source: string; uploadedBy: string; ownerType: string; active: boolean; deletable: boolean;
};
type Inventory = { items: StorageItem[]; totalObjects: number; totalBytes: number; truncated: boolean; scannedAt: string };

function sizeLabel(bytes: number) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 ** 2) return (bytes / 1024).toFixed(1) + " KB";
  if (bytes < 1024 ** 3) return (bytes / 1024 ** 2).toFixed(2) + " MB";
  return (bytes / 1024 ** 3).toFixed(2) + " GB";
}

export default function StorageAdminPage() {
  const dialogs = useDialogs();
  const a = useAdmin();
  const user = a.status === "admin" ? a.user : null;
  const [data, setData] = useState<Inventory | null>(null);
  const [search, setSearch] = useState("");
  const [source, setSource] = useState("all");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true); setMessage("");
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/admin/storage", { headers: { Authorization: "Bearer " + token }, cache: "no-store" });
      if (!res.ok) throw new Error(await res.text());
      setData(await res.json());
    } catch (e) { setMessage((e as Error).message); }
    finally { setLoading(false); }
  }, [user]);

  useEffect(() => { load(); }, [load]);

  const visible = useMemo(() => (data?.items ?? []).filter((item) => {
    if (source !== "all" && item.ownerType !== source) return false;
    const q = search.trim().toLowerCase();
    return !q || [item.key, item.title, item.source, item.uploadedBy].some((v) => String(v).toLowerCase().includes(q));
  }), [data, search, source]);

  async function download(item: StorageItem) {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/admin/storage/object?key=" + encodeURIComponent(item.key), { headers: { Authorization: "Bearer " + token } });
      if (!res.ok) throw new Error(await res.text());
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = item.key.split("/").pop() ?? "file";
      document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    } catch (e) { setMessage((e as Error).message); }
  }

  async function remove(item: StorageItem) {
    if (!user || !item.deletable) return;
    if (!(await dialogs.confirm("Hapus file orphan ini secara permanen dari Cloudflare R2? Tindakan tidak dapat dibatalkan.", {title:"Hapus file storage", confirmLabel:"Hapus permanen"}))) return;
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/admin/storage/object?key=" + encodeURIComponent(item.key), { method: "DELETE", headers: { Authorization: "Bearer " + token } });
      if (!res.ok) throw new Error(await res.text());
      setMessage("File orphan berhasil dihapus dari storage.");
      await load();
    } catch (e) { setMessage((e as Error).message); }
  }

  if (a.status === "loading") return <p className="muted">Memeriksa akses...</p>;
  if (a.status === "anon") return <p className="muted">Silakan masuk terlebih dahulu.</p>;
  if (a.status === "denied") return <div className="card"><h3>Akses ditolak</h3></div>;
  if (a.status === "error") return <p className="muted">Error: {a.message}</p>;

  return <div className="stack">
    <div className="row space">
      <div><h1>Cloud Storage</h1><p className="small">Inventaris objek Cloudflare R2 dan pemeriksaan file.</p></div>
      <Link href="/dashboard" className="btn btn-sm">← Dashboard</Link>
    </div>
    <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))" }}>
      <div className="stat"><b>{data?.totalObjects ?? "—"}</b><span>Objek terdata</span></div>
      <div className="stat"><b>{data ? sizeLabel(data.totalBytes) : "—"}</b><span>Total ukuran terdata</span></div>
      <div className="stat"><b>{data?.items.filter(x => x.deletable).length ?? "—"}</b><span>File orphan terdeteksi</span></div>
    </div>
    <div className="card stack">
      <div className="row space"><b>Inventaris file</b><button className="btn btn-sm" disabled={loading} onClick={load}>{loading ? "Memindai..." : "Pindai ulang"}</button></div>
      <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Cari nama file, key, uploader..." />
      <select value={source} onChange={e => setSource(e.target.value)}>
        <option value="all">Semua sumber upload</option><option value="admin">Admin</option><option value="user">Member</option><option value="guest">Pengunjung / Guest</option><option value="unknown">Belum teridentifikasi</option>
      </select>
      {data?.truncated && <p className="small">Inventaris dibatasi 1.000 objek per pemindaian. Ada kemungkinan objek lain belum tercantum.</p>}
      {data && <p className="small">Terakhir dipindai: {new Date(data.scannedAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} WIB</p>}
    </div>
    {message && <div className="card"><p className="small">{message}</p></div>}
    {visible.length === 0 && !loading && <div className="card"><p className="muted">Tidak ada file yang cocok.</p></div>}
    <div className="stack">
      {visible.map(item => <article className="card stack" key={item.key} style={{ gap: 8 }}>
        <div className="row space" style={{ alignItems: "flex-start" }}>
          <div style={{ minWidth: 0, overflowWrap: "anywhere" }}><b>{item.title}</b><p className="small" style={{ margin: "3px 0" }}>{item.source}</p></div>
          <b style={{ whiteSpace: "nowrap" }}>{sizeLabel(item.size)}</b>
        </div>
        <p className="small" style={{ margin: 0 }}>Uploader: <b>{item.uploadedBy}</b></p>
        <p className="small" style={{ margin: 0, overflowWrap: "anywhere" }}>Key: <code>{item.key}</code></p>
        <p className="small" style={{ margin: 0 }}>Terakhir diubah: {item.lastModified ? new Date(item.lastModified).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }) + " WIB" : "-"}</p>
        <div className="row" style={{ flexWrap: "wrap" }}>
          <button className="btn btn-outline btn-sm" onClick={() => download(item)}>Unduh</button>
          {item.deletable ? <button className="btn btn-danger btn-sm" onClick={() => remove(item)}>Hapus orphan</button> : <span className="small">File aktif / terlindungi</span>}
        </div>
      </article>)}
    </div>
  </div>;
}
