"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/lib/auth/useAdmin";
import { apiFetch, formatDate } from "@/lib/api";

type S = {
  id: string;
  userEmail: string | null;
  challengeTitle: string;
  taskTitle: string;
  answer: string;
  createdAt: string;
};

export default function AdminSubmissionsPage() {
  const a = useAdmin();
  const [items, setItems] = useState<S[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const user = a.status === "admin" ? a.user : null;

  const load = useCallback(async () => {
    if (!user) return;
    try {
      setItems((await apiFetch<{ items: S[] }>(user, "/api/admin/submissions")).items);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  async function decide(id: string, decision: "approve" | "reject") {
    if (!user) return;
    setBusy(id);
    setMsg(null);
    try {
      await apiFetch(user, "/api/admin/submissions", {
        method: "POST",
        body: JSON.stringify({ id, decision, reason: reasons[id] ?? "" }),
      });
      load();
    } catch (err) {
      setMsg((err as Error).message);
      load();
    } finally {
      setBusy(null);
    }
  }

  if (a.status === "loading") return <p className="muted">Memeriksa akses...</p>;
  if (a.status === "anon") return <p className="muted">Silakan masuk terlebih dahulu.</p>;
  if (a.status === "denied") return <div className="card"><h3>Akses ditolak</h3></div>;
  if (a.status === "error") return <p className="muted">Error: {a.message}</p>;

  return (
    <div className="stack">
      <div className="row space">
        <h1>Review Queue</h1>
        <Link href="/dashboard" className="btn">← Dashboard</Link>
      </div>
      {msg && <p className="muted">{msg}</p>}
      {items.length === 0 && <div className="card"><p>Tidak ada bukti yang menunggu review.</p></div>}
      <div className="stack">
        {items.map((s) => (
          <div className="card stack" key={s.id}>
            <div className="row space">
              <h3>{s.challengeTitle}</h3>
              <span className="small">{formatDate(s.createdAt)}</span>
            </div>
            <p>Tugas: {s.taskTitle}</p>
            <p className="small">Pengguna: {s.userEmail ?? "-"}</p>
            <div className="card" style={{ background: "var(--panel-2)", wordBreak: "break-word" }}>
              <p style={{ color: "var(--text)" }}>{s.answer}</p>
            </div>
            <label className="field">Alasan (opsional, ikut dikirim ke pengguna bila ditolak)
              <input
                value={reasons[s.id] ?? ""}
                maxLength={300}
                onChange={(e) => setReasons({ ...reasons, [s.id]: e.target.value })}
              />
            </label>
            <div className="row">
              <button className="btn btn-primary" disabled={busy === s.id} onClick={() => decide(s.id, "approve")}>
                Setujui
              </button>
              <button className="btn btn-danger" disabled={busy === s.id} onClick={() => decide(s.id, "reject")}>
                Tolak
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
