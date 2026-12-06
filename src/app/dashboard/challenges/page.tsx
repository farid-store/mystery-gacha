"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/lib/auth/useAdmin";
import { apiFetch } from "@/lib/api";

type Row = {
  id: string;
  title: string;
  status: string;
  participantCount: number;
  participantLimit: number;
  taskCount: number;
};
type RewardOpt = { id: string; title: string; stock: number; claimed: number };
type TaskForm = {
  title: string;
  instruction: string;
  verification: "honor" | "code" | "manual";
  url: string;
  buttonLabel: string;
  code: string;
};

const STATUSES = ["draft", "active", "paused", "ended", "archived"];
const emptyTask = (): TaskForm => ({
  title: "", instruction: "", verification: "honor", url: "", buttonLabel: "", code: "",
});

export default function AdminChallengesPage() {
  const a = useAdmin();
  const [items, setItems] = useState<Row[]>([]);
  const [rewards, setRewards] = useState<RewardOpt[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("draft");
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");
  const [limit, setLimit] = useState("0");
  const [rule, setRule] = useState("all");
  const [minTasks, setMinTasks] = useState("1");
  const [rewardId, setRewardId] = useState("");
  const [rewardLabel, setRewardLabel] = useState("");
  const [tasks, setTasks] = useState<TaskForm[]>([emptyTask()]);

  const user = a.status === "admin" ? a.user : null;

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const [c, r] = await Promise.all([
        apiFetch<{ items: Row[] }>(user, "/api/admin/challenges"),
        apiFetch<{ items: RewardOpt[] }>(user, "/api/admin/rewards"),
      ]);
      setItems(c.items);
      setRewards(r.items);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  function setTask(i: number, patch: Partial<TaskForm>) {
    setTasks((prev) => prev.map((t, idx) => (idx === i ? { ...t, ...patch } : t)));
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    setMsg(null);
    try {
      await apiFetch(user, "/api/admin/challenges", {
        method: "POST",
        body: JSON.stringify({
          title,
          description,
          status,
          startAt: startAt ? new Date(startAt).toISOString() : "",
          endAt: endAt ? new Date(endAt).toISOString() : "",
          participantLimit: limit,
          completionRule: rule,
          minTasks: rule === "min" ? minTasks : undefined,
          rewardId,
          rewardLabel,
          tasks: tasks.map((t) => ({
            title: t.title,
            instruction: t.instruction,
            verification: t.verification,
            url: t.url,
            buttonLabel: t.buttonLabel,
            code: t.verification === "code" ? t.code : undefined,
          })),
        }),
      });
      setTitle(""); setDescription(""); setStatus("draft");
      setStartAt(""); setEndAt(""); setLimit("0"); setRule("all");
      setRewardId(""); setRewardLabel(""); setTasks([emptyTask()]);
      setMsg("Challenge dibuat.");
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
      await apiFetch(user, "/api/admin/challenges", {
        method: "PATCH",
        body: JSON.stringify({ id, status: s }),
      });
      load();
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  async function remove(id: string) {
    if (!user || !window.confirm("Hapus challenge ini?")) return;
    try {
      await apiFetch(user, `/api/admin/challenges?id=${encodeURIComponent(id)}`, { method: "DELETE" });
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
        <h1>Challenge Builder</h1>
        <Link href="/dashboard" className="btn">← Dashboard</Link>
      </div>

      <form className="card stack" onSubmit={create}>
        <h3>Buat challenge baru</h3>
        <label className="field">Judul
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required />
        </label>
        <label className="field">Deskripsi &amp; syarat
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} rows={3} />
        </label>

        <div className="grid">
          <label className="field">Status
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <label className="field">Mulai (opsional)
            <input type="datetime-local" value={startAt} onChange={(e) => setStartAt(e.target.value)} />
          </label>
          <label className="field">Berakhir (opsional)
            <input type="datetime-local" value={endAt} onChange={(e) => setEndAt(e.target.value)} />
          </label>
          <label className="field">Batas peserta (0 = tanpa batas)
            <input type="number" min={0} value={limit} onChange={(e) => setLimit(e.target.value)} />
          </label>
        </div>

        <div className="grid">
          <label className="field">Aturan selesai
            <select value={rule} onChange={(e) => setRule(e.target.value)}>
              <option value="all">Semua tugas</option>
              <option value="min">Minimal N tugas</option>
            </select>
          </label>
          {rule === "min" && (
            <label className="field">Minimal tugas
              <input type="number" min={1} value={minTasks} onChange={(e) => setMinTasks(e.target.value)} />
            </label>
          )}
          <label className="field">Hadiah (rahasia)
            <select value={rewardId} onChange={(e) => setRewardId(e.target.value)}>
              <option value="">Tanpa hadiah</option>
              {rewards.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title} (sisa {Math.max(r.stock - r.claimed, 0)})
                </option>
              ))}
            </select>
          </label>
          <label className="field">Label hadiah (tampil publik)
            <input value={rewardLabel} onChange={(e) => setRewardLabel(e.target.value)} maxLength={100} placeholder="mis. Voucher spesial" />
          </label>
        </div>

        <h3 style={{ marginTop: 8 }}>Tugas</h3>
        {tasks.map((t, i) => (
          <div className="card stack" key={i} style={{ background: "var(--panel-2)" }}>
            <div className="row space">
              <b>Tugas {i + 1}</b>
              {tasks.length > 1 && (
                <button type="button" className="btn btn-danger" onClick={() => setTasks(tasks.filter((_, x) => x !== i))}>
                  Hapus
                </button>
              )}
            </div>
            <label className="field">Judul tugas
              <input value={t.title} onChange={(e) => setTask(i, { title: e.target.value })} maxLength={120} required />
            </label>
            <label className="field">Instruksi
              <textarea value={t.instruction} onChange={(e) => setTask(i, { instruction: e.target.value })} maxLength={500} rows={2} />
            </label>
            <div className="grid">
              <label className="field">Link tujuan (https, opsional)
                <input value={t.url} onChange={(e) => setTask(i, { url: e.target.value })} placeholder="https://..." />
              </label>
              <label className="field">Label tombol
                <input value={t.buttonLabel} onChange={(e) => setTask(i, { buttonLabel: e.target.value })} maxLength={40} />
              </label>
              <label className="field">Verifikasi
                <select value={t.verification} onChange={(e) => setTask(i, { verification: e.target.value as TaskForm["verification"] })}>
                  <option value="honor">Pernyataan (tidak diverifikasi)</option>
                  <option value="code">Kode</option>
                  <option value="manual">Manual (bukti, direview admin)</option>
                </select>
              </label>
              {t.verification === "code" && (
                <label className="field">Kode jawaban (rahasia)
                  <input value={t.code} onChange={(e) => setTask(i, { code: e.target.value })} maxLength={100} required />
                </label>
              )}
            </div>
          </div>
        ))}
        {tasks.length < 10 && (
          <div>
            <button type="button" className="btn" onClick={() => setTasks([...tasks, emptyTask()])}>
              + Tambah tugas
            </button>
          </div>
        )}

        <div className="row">
          <button className="btn btn-primary" disabled={busy}>{busy ? "Menyimpan..." : "Simpan challenge"}</button>
          {msg && <span className="muted">{msg}</span>}
        </div>
        <p className="small">
          Klik tautan bukan bukti follow/like/join. Pilih <b>Manual</b> bila Anda butuh bukti yang benar-benar diperiksa.
          Challenge berstatus <b>draft</b> dan <b>archived</b> tidak tampil ke publik.
        </p>
      </form>

      <div className="stack">
        <h2 className="section-title">Daftar challenge</h2>
        {items.length === 0 && <p className="muted">Belum ada challenge.</p>}
        {items.map((c) => (
          <div className="card" key={c.id}>
            <div className="row space">
              <h3>{c.title}</h3>
              <span className="badge">{c.status}</span>
            </div>
            <p className="small">
              {c.taskCount} tugas · {c.participantCount}
              {c.participantLimit > 0 ? `/${c.participantLimit}` : ""} peserta
            </p>
            <div className="row" style={{ marginTop: 12 }}>
              <select value={c.status} onChange={(e) => changeStatus(c.id, e.target.value)}>
                {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <button className="btn btn-danger" onClick={() => remove(c.id)}>Hapus</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
