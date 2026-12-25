"use client";


import { useDialogs } from "@/components/Dialogs";import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/lib/auth/useAdmin";
import { apiFetch, formatDate } from "@/lib/api";

type Ev = {
  id: string;
  title: string;
  description?: string;
  status: string;
  startAt: string | null;
  endAt: string | null;
  link: string | null;
};

const STATUSES = ["draft", "scheduled", "active", "ended", "archived"];

export default function AdminEventsPage() {
  const dialogs = useDialogs();
  const a = useAdmin();
  const [items, setItems] = useState<Ev[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("draft");
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");
  const [link, setLink] = useState("");

  const user = a.status === "admin" ? a.user : null;

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const d = await apiFetch<{ items: Ev[] }>(user, "/api/admin/events");
      setItems(d.items);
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
      await apiFetch(user, "/api/admin/events", {
        method: "POST",
        body: JSON.stringify({
          title,
          description,
          status,
          startAt: startAt ? new Date(startAt).toISOString() : "",
          endAt: endAt ? new Date(endAt).toISOString() : "",
          link,
        }),
      });
      setTitle(""); setDescription(""); setStatus("draft");
      setStartAt(""); setEndAt(""); setLink("");
      setMsg("Event dibuat.");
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
      await apiFetch(user, "/api/admin/events", {
        method: "PATCH",
        body: JSON.stringify({ id, status: s }),
      });
      load();
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  async function remove(id: string) {
    if (!user || !(await dialogs.confirm("Hapus event ini secara permanen?", {title:"Hapus event", confirmLabel:"Hapus permanen"}))) return;
    try {
      await apiFetch(user, `/api/admin/events?id=${encodeURIComponent(id)}`, { method: "DELETE" });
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
        <h1>Events &amp; Giveaways</h1>
        <Link href="/dashboard" className="btn">← Dashboard</Link>
      </div>

      <form className="card stack" onSubmit={create}>
        <h3>Buat event baru</h3>
        <label className="field">Judul
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required />
        </label>
        <label className="field">Deskripsi
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} rows={4} />
        </label>
        <div className="grid">
          <label className="field">Status
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <label className="field">Mulai (waktu perangkat Anda)
            <input type="datetime-local" value={startAt} onChange={(e) => setStartAt(e.target.value)} />
          </label>
          <label className="field">Selesai
            <input type="datetime-local" value={endAt} onChange={(e) => setEndAt(e.target.value)} />
          </label>
        </div>
        <label className="field">Link internal (opsional, misal /challenges)
          <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="/events" />
        </label>
        <div className="row">
          <button className="btn btn-primary" disabled={busy}>{busy ? "Menyimpan..." : "Simpan event"}</button>
          {msg && <span className="muted">{msg}</span>}
        </div>
        <p className="small">Status <b>draft</b> dan <b>archived</b> tidak tampil ke publik.</p>
      </form>

      <div className="stack">
        {items.length === 0 && <p className="muted">Belum ada event.</p>}
        {items.map((e) => (
          <div className="card" key={e.id}>
            <div className="row space">
              <h3>{e.title}</h3>
              <span className="badge">{e.status}</span>
            </div>
            {e.description && <p>{e.description}</p>}
            <p className="small">{formatDate(e.startAt)} → {formatDate(e.endAt)}</p>
            <div className="row" style={{ marginTop: 12 }}>
              <select value={e.status} onChange={(ev) => changeStatus(e.id, ev.target.value)}>
                {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <button className="btn btn-danger" onClick={() => remove(e.id)}>Hapus</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
