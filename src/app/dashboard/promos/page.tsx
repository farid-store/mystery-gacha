"use client";


import { useDialogs } from "@/components/Dialogs";import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/lib/auth/useAdmin";
import { useToast } from "@/components/Toast";
import { apiFetch, formatDate } from "@/lib/api";

type P = {
  id: string;
  credits: number;
  maxUses: number;
  used: number;
  expiresAt: string | null;
  active: boolean;
};

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const randomCode = () =>
  Array.from({ length: 8 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join("");

export default function AdminPromosPage() {
  const dialogs = useDialogs();
  const a = useAdmin();
  const toast = useToast();
  const [items, setItems] = useState<P[]>([]);
  const [busy, setBusy] = useState(false);

  const [code, setCode] = useState("");
  const [credits, setCredits] = useState("50");
  const [maxUses, setMaxUses] = useState("0");
  const [expiresAt, setExpiresAt] = useState("");

  const user = a.status === "admin" ? a.user : null;

  const load = useCallback(async () => {
    if (!user) return;
    try {
      setItems((await apiFetch<{ items: P[] }>(user, "/api/admin/promos")).items);
    } catch (e) {
      toast((e as Error).message, "err");
    }
  }, [user, toast]);

  useEffect(() => {
    load();
  }, [load]);

  async function create() {
    if (!user) return;
    if (!code.trim()) return toast("Isi kodenya dulu (atau tekan Acak).", "err");
    setBusy(true);
    try {
      await apiFetch(user, "/api/admin/promos", {
        method: "POST",
        body: JSON.stringify({
          code, credits, maxUses,
          expiresAt: expiresAt ? new Date(expiresAt).toISOString() : "",
        }),
      });
      toast("Kode promo dibuat 🎉", "ok");
      setCode(""); setMaxUses("0"); setExpiresAt("");
      load();
    } catch (e) {
      toast((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  async function toggle(p: P) {
    if (!user) return;
    try {
      await apiFetch(user, "/api/admin/promos", { method: "PATCH", body: JSON.stringify({ code: p.id, active: !p.active }) });
      load();
    } catch (e) {
      toast((e as Error).message, "err");
    }
  }

  async function remove(p: P) {
    if (!user || !(await dialogs.confirm(`Hapus kode ${p.id}?`, {title:"Hapus kode promo", confirmLabel:"Hapus"}))) return;
    try {
      await apiFetch(user, `/api/admin/promos?code=${encodeURIComponent(p.id)}`, { method: "DELETE" });
      load();
    } catch (e) {
      toast((e as Error).message, "err");
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast("Disalin 📋", "ok");
    } catch {
      toast("Gagal menyalin.", "err");
    }
  }

  if (a.status === "loading") return <div className="skeleton" style={{ height: 300 }} />;
  if (a.status === "anon") return <p className="muted">Silakan masuk terlebih dahulu.</p>;
  if (a.status === "denied") return <div className="card"><h3>Akses ditolak</h3></div>;
  if (a.status === "error") return <p className="muted">Error: {a.message}</p>;

  return (
    <div className="stack">
      <div className="row space">
        <h1>🎟️ Kode Promo</h1>
        <Link href="/dashboard" className="btn btn-sm">← Dashboard</Link>
      </div>

      <div className="card stack">
        <div className="row" style={{ flexWrap: "nowrap" }}>
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={32} placeholder="KODE (huruf/angka)" />
          <button className="btn" onClick={() => setCode(randomCode())}>🎲 Acak</button>
        </div>
        <div className="field">Kredit per pemakaian
          <div className="chips">
            {[20, 50, 100, 500].map((n) => (
              <button key={n} className={`chip ${credits === String(n) ? "on" : ""}`} onClick={() => setCredits(String(n))}>💎 {n}</button>
            ))}
            <input type="number" min={1} value={credits} onChange={(e) => setCredits(e.target.value)} style={{ width: 100 }} />
          </div>
        </div>
        <div className="grid">
          <label className="field">Kuota pemakai (0 = tanpa batas)
            <input type="number" min={0} value={maxUses} onChange={(e) => setMaxUses(e.target.value)} />
          </label>
          <label className="field">Kedaluwarsa (opsional)
            <input type="datetime-local" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
          </label>
        </div>
        <div><button className="btn btn-primary btn-lg" disabled={busy} onClick={create}>🚀 Buat kode</button></div>
        <p className="small">Satu akun hanya bisa memakai satu kode yang sama sekali.</p>
      </div>

      <h2 className="section-title">Daftar kode</h2>
      {items.length === 0 && <p className="muted">Belum ada kode.</p>}
      <div className="stack">
        {items.map((p) => (
          <div className="card stack" key={p.id} style={{ gap: 10, opacity: p.active ? 1 : 0.6 }}>
            <div className="row space">
              <div className="row" style={{ gap: 8 }}>
                <code style={{ fontSize: 18, letterSpacing: "0.1em" }}>{p.id}</code>
                <button className="btn btn-sm" onClick={() => copy(p.id)}>Salin</button>
              </div>
              <span className="badge badge-active" style={{ marginBottom: 0 }}>💎 {p.credits}</span>
            </div>
            <p className="small" style={{ margin: 0 }}>
              Dipakai {p.used}{p.maxUses > 0 ? `/${p.maxUses}` : ""}x · Kedaluwarsa: {p.expiresAt ? formatDate(p.expiresAt) : "tidak ada"}
            </p>
            {p.maxUses > 0 && <div className="progress"><i style={{ width: `${Math.min(100, (p.used / p.maxUses) * 100)}%` }} /></div>}
            <div className="row">
              <button className="btn btn-sm" onClick={() => toggle(p)}>{p.active ? "Nonaktifkan" : "Aktifkan"}</button>
              <button className="btn btn-sm btn-danger" onClick={() => remove(p)}>Hapus</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
