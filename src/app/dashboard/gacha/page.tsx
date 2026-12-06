"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/lib/auth/useAdmin";
import { apiFetch } from "@/lib/api";
import { RARITIES, RARITY_COLOR, RARITY_LABEL, type Rarity } from "@/lib/gacha-constants";

type Entry = { id: string; title: string; rarity: Rarity; weight: number; stock: number | null };
type Pkg = {
  id: string;
  name: string;
  cost: number;
  status: string;
  pool: Entry[];
  poolVersion?: number;
};
type EntryForm = { title: string; rarity: Rarity; weight: string; stock: string };

const STATUSES = ["draft", "active", "archived"];
const emptyEntry = (): EntryForm => ({ title: "", rarity: "common", weight: "100", stock: "" });

export default function AdminGachaPage() {
  const a = useAdmin();
  const [items, setItems] = useState<Pkg[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [cost, setCost] = useState("10");
  const [status, setStatus] = useState("draft");
  const [pool, setPool] = useState<EntryForm[]>([emptyEntry()]);

  const [credEmail, setCredEmail] = useState("");
  const [credAmount, setCredAmount] = useState("100");

  const user = a.status === "admin" ? a.user : null;

  const load = useCallback(async () => {
    if (!user) return;
    try {
      setItems((await apiFetch<{ items: Pkg[] }>(user, "/api/admin/gacha")).items);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  function setEntry(i: number, patch: Partial<EntryForm>) {
    setPool((prev) => prev.map((e, idx) => (idx === i ? { ...e, ...patch } : e)));
  }

  const totalWeight = pool.reduce((s, e) => s + (Number(e.weight) > 0 ? Number(e.weight) : 0), 0);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    setMsg(null);
    try {
      await apiFetch(user, "/api/admin/gacha", {
        method: "POST",
        body: JSON.stringify({ name, description, cost, status, pool }),
      });
      setName(""); setDescription(""); setCost("10"); setStatus("draft"); setPool([emptyEntry()]);
      setMsg("Paket dibuat.");
      load();
    } catch (err) {
      setMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(id: string, s: string) {
    if (!user) return;
    try {
      await apiFetch(user, "/api/admin/gacha", { method: "PATCH", body: JSON.stringify({ id, status: s }) });
      load();
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  async function restock(id: string, entryId: string) {
    if (!user) return;
    const n = window.prompt("Tambah stok berapa?", "10");
    if (!n) return;
    try {
      await apiFetch(user, "/api/admin/gacha", {
        method: "PATCH",
        body: JSON.stringify({ id, restock: { entryId, amount: n } }),
      });
      load();
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  async function remove(id: string) {
    if (!user || !window.confirm("Hapus paket ini? Riwayat pengguna tetap tersimpan.")) return;
    try {
      await apiFetch(user, `/api/admin/gacha?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      load();
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  async function grant(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    try {
      const r = await apiFetch<{ balance: number }>(user, "/api/admin/credits", {
        method: "POST",
        body: JSON.stringify({ email: credEmail, amount: credAmount }),
      });
      setMsg(`Kredit diberikan. Saldo sekarang: ${r.balance}.`);
      setCredEmail("");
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
        <h1>Gacha Packages &amp; Pools</h1>
        <Link href="/dashboard" className="btn">← Dashboard</Link>
      </div>

      {msg && <div className="card"><p>{msg}</p></div>}

      <form className="card stack" onSubmit={create}>
        <h3>Buat paket baru</h3>
        <label className="field">Nama paket
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required />
        </label>
        <label className="field">Deskripsi
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} rows={2} />
        </label>
        <div className="grid">
          <label className="field">Harga (kredit)
            <input type="number" min={1} value={cost} onChange={(e) => setCost(e.target.value)} required />
          </label>
          <label className="field">Status
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
        </div>

        <h3>Isi pool</h3>
        <p className="small">
          Bobot adalah angka relatif (bukan persen). Peluang item = bobot ÷ total bobot. Stok kosong = tidak terbatas.
        </p>
        {pool.map((e, i) => {
          const pct = totalWeight > 0 && Number(e.weight) > 0 ? ((Number(e.weight) / totalWeight) * 100).toFixed(2) : "0";
          return (
            <div className="card stack" key={i} style={{ background: "var(--panel-2)" }}>
              <div className="row space">
                <b>Item {i + 1} · ≈ {pct}%</b>
                {pool.length > 1 && (
                  <button type="button" className="btn btn-danger" onClick={() => setPool(pool.filter((_, x) => x !== i))}>
                    Hapus
                  </button>
                )}
              </div>
              <div className="grid">
                <label className="field">Judul hadiah
                  <input value={e.title} onChange={(ev) => setEntry(i, { title: ev.target.value })} maxLength={60} required />
                </label>
                <label className="field">Rarity
                  <select value={e.rarity} onChange={(ev) => setEntry(i, { rarity: ev.target.value as Rarity })}>
                    {RARITIES.map((r) => <option key={r} value={r}>{RARITY_LABEL[r]}</option>)}
                  </select>
                </label>
                <label className="field">Bobot
                  <input type="number" min={1} value={e.weight} onChange={(ev) => setEntry(i, { weight: ev.target.value })} required />
                </label>
                <label className="field">Stok (kosong = tak terbatas)
                  <input type="number" min={0} value={e.stock} onChange={(ev) => setEntry(i, { stock: ev.target.value })} />
                </label>
              </div>
            </div>
          );
        })}
        {pool.length < 30 && (
          <div><button type="button" className="btn" onClick={() => setPool([...pool, emptyEntry()])}>+ Tambah item</button></div>
        )}

        <div className="row">
          <button className="btn btn-primary" disabled={busy}>{busy ? "Menyimpan..." : "Simpan paket"}</button>
        </div>
        <p className="small">
          Pool tidak bisa diedit setelah dibuat (agar riwayat tetap konsisten), kecuali restock stok.
          Untuk mengubah isi, buat paket baru dan arsipkan yang lama.
        </p>
      </form>

      <form className="card stack" onSubmit={grant}>
        <h3>Beri kredit virtual</h3>
        <div className="grid">
          <label className="field">Email pengguna (sudah pernah login)
            <input type="email" value={credEmail} onChange={(e) => setCredEmail(e.target.value)} required />
          </label>
          <label className="field">Jumlah
            <input type="number" min={1} value={credAmount} onChange={(e) => setCredAmount(e.target.value)} required />
          </label>
        </div>
        <div><button className="btn">Beri kredit</button></div>
      </form>

      <div className="stack">
        <h2 className="section-title">Daftar paket</h2>
        {items.length === 0 && <p className="muted">Belum ada paket.</p>}
        {items.map((p) => (
          <div className="card stack" key={p.id}>
            <div className="row space">
              <h3>{p.name} · {p.cost} kredit</h3>
              <span className="badge">{p.status}</span>
            </div>
            <div className="stack">
              {p.pool.map((e) => (
                <div className="row space" key={e.id}>
                  <span style={{ color: RARITY_COLOR[e.rarity] }}>
                    {e.title} ({RARITY_LABEL[e.rarity]}, bobot {e.weight})
                  </span>
                  <span className="row">
                    <span className="small">Stok: {e.stock === null ? "∞" : e.stock}</span>
                    {e.stock !== null && (
                      <button className="btn" onClick={() => restock(p.id, e.id)}>+ Stok</button>
                    )}
                  </span>
                </div>
              ))}
            </div>
            <div className="row">
              <select value={p.status} onChange={(e) => changeStatus(p.id, e.target.value)}>
                {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <button className="btn btn-danger" onClick={() => remove(p.id)}>Hapus</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
