"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/lib/auth/useAdmin";
import { apiFetch } from "@/lib/api";

type R = {
  id: string;
  title: string;
  type: string;
  preview: string;
  stock: number;
  claimed: number;
};

export default function AdminRewardsPage() {
  const a = useAdmin();
  const [items, setItems] = useState<R[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [title, setTitle] = useState("");
  const [type, setType] = useState("url");
  const [payload, setPayload] = useState("");
  const [instructions, setInstructions] = useState("");
  const [stock, setStock] = useState("1");

  const user = a.status === "admin" ? a.user : null;

  const load = useCallback(async () => {
    if (!user) return;
    try {
      setItems((await apiFetch<{ items: R[] }>(user, "/api/admin/rewards")).items);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    setMsg(null);
    try {
      await apiFetch(user, "/api/admin/rewards", {
        method: "POST",
        body: JSON.stringify({ title, type, payload, instructions, stock }),
      });
      setTitle(""); setPayload(""); setInstructions(""); setStock("1");
      setMsg("Hadiah dibuat.");
      load();
    } catch (err) {
      setMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function addStock(id: string) {
    if (!user) return;
    const n = window.prompt("Tambah stok berapa?", "10");
    if (!n) return;
    try {
      await apiFetch(user, "/api/admin/rewards", {
        method: "PATCH",
        body: JSON.stringify({ id, addStock: n }),
      });
      load();
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  async function remove(id: string) {
    if (!user || !window.confirm("Hapus hadiah ini?")) return;
    try {
      await apiFetch(user, `/api/admin/rewards?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      load();
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  if (a.status === "loading") return <p className="muted">Memeriksa akses...</p>;
  if (a.status === "anon") return <p className="muted">Silakan masuk terlebih dahulu.</p>;
  if (a.status === "denied") return <div className="card"><h3>Akses ditolak</h3></div>;
  if (a.status === "error") return <p className="muted">Error: {a.message}</p>;

  return (
    <div className="stack">
      <div className="row space">
        <h1>Rewards &amp; Inventory</h1>
        <Link href="/dashboard" className="btn">← Dashboard</Link>
      </div>

      <form className="card stack" onSubmit={create}>
        <h3>Tambah hadiah</h3>
        <p className="small">
          Satu hadiah = satu isi yang sama untuk semua penerima (misalnya satu link atau satu kode promo),
          dengan batas stok. Isi hadiah tidak ditampilkan lagi setelah disimpan, dan hanya diberikan
          ke pengguna yang berhak mengklaim. Untuk kode unik per orang, tambahkan satu hadiah per kode
          dengan stok 1.
        </p>
        <label className="field">Judul hadiah
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} required />
        </label>
        <div className="grid">
          <label className="field">Tipe
            <select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="url">Link (https)</option>
              <option value="code">Kode / voucher</option>
              <option value="text">Teks lain</option>
            </select>
          </label>
          <label className="field">Stok
            <input type="number" min={0} value={stock} onChange={(e) => setStock(e.target.value)} required />
          </label>
        </div>
        <label className="field">Isi hadiah (rahasia)
          <textarea value={payload} onChange={(e) => setPayload(e.target.value)} maxLength={2000} rows={2} required />
        </label>
        <label className="field">Petunjuk penggunaan (opsional)
          <textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} maxLength={500} rows={2} />
        </label>
        <div className="row">
          <button className="btn btn-primary" disabled={busy}>{busy ? "Menyimpan..." : "Simpan hadiah"}</button>
          {msg && <span className="muted">{msg}</span>}
        </div>
      </form>

      <div className="stack">
        {items.length === 0 && <p className="muted">Belum ada hadiah.</p>}
        {items.map((r) => (
          <div className="card" key={r.id}>
            <div className="row space">
              <h3>{r.title}</h3>
              <span className="badge">{r.type}</span>
            </div>
            <p className="small">Isi: {r.preview} · Terklaim {r.claimed} dari stok {r.stock}</p>
            <div className="row" style={{ marginTop: 12 }}>
              <button className="btn" onClick={() => addStock(r.id)}>+ Stok</button>
              <button className="btn btn-danger" onClick={() => remove(r.id)}>Hapus</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
