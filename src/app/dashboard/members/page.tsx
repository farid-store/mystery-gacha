"use client";


import { useDialogs } from "@/components/Dialogs";import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/lib/auth/useAdmin";
import { useToast } from "@/components/Toast";
import { apiFetch, formatDate } from "@/lib/api";
import { LEVELS, levelInfo, type LevelKey } from "@/lib/brand";

type M = {
  uid: string;
  email: string | null;
  name: string | null;
  level: string;
  effective: LevelKey;
  levelExpiresAt: string | null;
  credits: number;
  adminNote: string;
  createdAt: string;
  isModerator?: boolean;
};
type Edit = { level: LevelKey; days: string; note: string };

export default function AdminMembersPage() {
  const dialogs = useDialogs();
  const a = useAdmin();
  const toast = useToast();
  const [items, setItems] = useState<M[]>([]);
  const [q, setQ] = useState("");
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const user = a.status === "admin" ? a.user : null;

  const load = useCallback(
    async (query = "") => {
      if (!user) return;
      try {
        const d = await apiFetch<{ items: M[] }>(user, `/api/admin/members?q=${encodeURIComponent(query)}`);
        setItems(d.items);
        setLoaded(true);
      } catch (e) {
        toast((e as Error).message, "err");
      }
    },
    [user, toast]
  );

  useEffect(() => {
    load();
  }, [load]);

  const ed = (m: M): Edit => edits[m.uid] ?? { level: (m.level as LevelKey) ?? "member", days: "0", note: m.adminNote };
  const setEd = (m: M, patch: Partial<Edit>) => setEdits({ ...edits, [m.uid]: { ...ed(m), ...patch } });

  async function toggleModerator(m: M) {
    if (!user) return;
    const enabled = !m.isModerator;
    if (!(await dialogs.confirm(enabled ? "Jadikan member ini moderator Support?" : "Cabut akses moderator member ini?", {title:"Ubah akses moderator", confirmLabel:enabled?"Jadikan moderator":"Cabut akses"}))) return;
    setBusy(m.uid);
    try {
      await apiFetch(user, "/api/admin/moderators", { method: "POST", body: JSON.stringify({ uid: m.uid, enabled }) });
      toast(enabled ? "Akses moderator diberikan." : "Akses moderator dicabut.", "ok");
      await load(q);
    } catch (e) { toast((e as Error).message, "err"); }
    finally { setBusy(null); }
  }

  async function save(m: M) {
    if (!user) return;
    const e = ed(m);
    setBusy(m.uid);
    try {
      await apiFetch(user, "/api/admin/members", {
        method: "POST",
        body: JSON.stringify({ uid: m.uid, level: e.level, days: e.days, note: e.note }),
      });
      toast("Tersimpan ✅", "ok");
      const next = { ...edits };
      delete next[m.uid];
      setEdits(next);
      load(q);
    } catch (err) {
      toast((err as Error).message, "err");
    } finally {
      setBusy(null);
    }
  }

  if (a.status === "loading") return <div className="skeleton" style={{ height: 300 }} />;
  if (a.status === "anon") return <p className="muted">Silakan masuk terlebih dahulu.</p>;
  if (a.status === "denied") return <div className="card"><h3>Akses ditolak</h3></div>;
  if (a.status === "error") return <p className="muted">Error: {a.message}</p>;

  return (
    <div className="stack">
      <div className="row space">
        <h1>👥 Member</h1>
        <Link href="/dashboard" className="btn btn-sm">← Dashboard</Link>
      </div>

      <form
        className="row"
        style={{ flexWrap: "nowrap" }}
        onSubmit={(e) => {
          e.preventDefault();
          load(q.trim());
        }}
      >
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari email (awalan), kosong = pendaftar terbaru" />
        <button className="btn btn-primary">Cari</button>
      </form>

      {loaded && items.length === 0 && <div className="card"><p>Tidak ada member ditemukan.</p></div>}

      <div className="stack">
        {items.map((m) => {
          const e = ed(m);
          const info = levelInfo(m.effective);
          return (
            <div className="card stack" key={m.uid} style={{ gap: 10 }}>
              <div className="row space">
                <div>
                  <h3 style={{ margin: 0 }}>{m.name ?? m.email ?? m.uid}</h3>
                  <p className="small" style={{ margin: 0 }}>
                    {m.email ?? "-"} · 💎 {m.credits} · daftar {formatDate(m.createdAt)}
                  </p>
                </div>
                <span className="pill" style={{ color: info.color }}>
                  {info.icon} {info.name}
                  {m.levelExpiresAt ? ` · s/d ${formatDate(m.levelExpiresAt)}` : ""}
                </span>
              </div>

              <div className="chips">
                {LEVELS.map((l) => (
                  <button key={l.key} className={`chip ${e.level === l.key ? "on" : ""}`} onClick={() => setEd(m, { level: l.key })}>
                    {l.icon} {l.name}
                  </button>
                ))}
              </div>
              <div className="grid">
                <label className="field">Masa berlaku (hari, 0 = permanen)
                  <input type="number" min={0} value={e.days} onChange={(ev) => setEd(m, { days: ev.target.value })} />
                </label>
                <label className="field">Catatan admin
                  <input value={e.note} maxLength={300} onChange={(ev) => setEd(m, { note: ev.target.value })} />
                </label>
              </div>
              <div className="row">
                <button className="btn btn-primary" disabled={busy === m.uid} onClick={() => save(m)}>Simpan Level</button>
                <button className="btn" disabled={busy === m.uid} onClick={() => void toggleModerator(m)}>{m.isModerator ? "Cabut Moderator" : "Jadikan Moderator"}</button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
