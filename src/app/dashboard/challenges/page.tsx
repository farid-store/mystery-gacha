"use client";


import { useDialogs } from "@/components/Dialogs";import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/lib/auth/useAdmin";
import { useToast } from "@/components/Toast";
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
type Verif = "honor" | "code" | "manual";
type TaskForm = {
  title: string;
  instruction: string;
  verification: Verif;
  url: string;
  buttonLabel: string;
  code: string;
};

const STATUS_LABEL: Record<string, string> = {
  draft: "Draft", active: "Aktif", paused: "Dijeda", ended: "Selesai", archived: "Arsip",
};

const VERIF: { id: Verif; icon: string; label: string; help: string }[] = [
  { id: "honor", icon: "👆", label: "Pernyataan", help: "Pengguna cukup menekan \"sudah\". Tidak diverifikasi, cocok untuk tugas ringan." },
  { id: "code", icon: "🔑", label: "Kode", help: "Pengguna harus mengetik kode rahasia yang kamu tentukan." },
  { id: "manual", icon: "📸", label: "Bukti", help: "Pengguna mengirim bukti, lalu kamu setujui atau tolak di Review Bukti." },
];

const TEMPLATES: { icon: string; label: string; make: () => TaskForm }[] = [
  {
    icon: "📸", label: "Follow akun",
    make: () => ({ title: "Follow akun kami", instruction: "Follow akunnya, lalu kirim username kamu sebagai bukti.", verification: "manual", url: "", buttonLabel: "Buka profil", code: "" }),
  },
  {
    icon: "🔗", label: "Kunjungi link",
    make: () => ({ title: "Kunjungi halaman ini", instruction: "Buka tautan berikut, lalu kembali ke sini.", verification: "honor", url: "", buttonLabel: "Buka link", code: "" }),
  },
  {
    icon: "🔑", label: "Masukkan kode",
    make: () => ({ title: "Masukkan kode rahasia", instruction: "Temukan kodenya di postingan kami.", verification: "code", url: "", buttonLabel: "", code: "" }),
  },
  {
    icon: "📝", label: "Kirim bukti",
    make: () => ({ title: "Kirim bukti", instruction: "Tulis username atau tempel link buktimu.", verification: "manual", url: "", buttonLabel: "", code: "" }),
  },
];

export default function AdminChallengesPage() {
  const dialogs = useDialogs();
  const a = useAdmin();
  const toast = useToast();
  const [items, setItems] = useState<Row[]>([]);
  const [rewards, setRewards] = useState<RewardOpt[]>([]);
  const [busy, setBusy] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [tasks, setTasks] = useState<TaskForm[]>([]);
  const [rewardId, setRewardId] = useState("");
  const [rewardLabel, setRewardLabel] = useState("");
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");
  const [limit, setLimit] = useState("0");
  const [rule, setRule] = useState("all");
  const [minTasks, setMinTasks] = useState("1");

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
      toast((e as Error).message, "err");
    }
  }, [user, toast]);

  useEffect(() => {
    load();
  }, [load]);

  function setTask(i: number, patch: Partial<TaskForm>) {
    setTasks((prev) => prev.map((t, idx) => (idx === i ? { ...t, ...patch } : t)));
  }

  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= tasks.length) return;
    const next = [...tasks];
    [next[i], next[j]] = [next[j], next[i]];
    setTasks(next);
  }

  async function save(status: "draft" | "active") {
    if (!user) return;
    if (!title.trim()) return toast("Isi judul misi dulu.", "err");
    if (tasks.length === 0) return toast("Tambahkan minimal 1 tugas.", "err");
    setBusy(true);
    try {
      await apiFetch(user, "/api/admin/challenges", {
        method: "POST",
        body: JSON.stringify({
          title, description, status,
          startAt: startAt ? new Date(startAt).toISOString() : "",
          endAt: endAt ? new Date(endAt).toISOString() : "",
          participantLimit: limit,
          completionRule: rule,
          minTasks: rule === "min" ? minTasks : undefined,
          rewardId, rewardLabel,
          tasks: tasks.map((t) => ({
            title: t.title, instruction: t.instruction, verification: t.verification,
            url: t.url, buttonLabel: t.buttonLabel,
            code: t.verification === "code" ? t.code : undefined,
          })),
        }),
      });
      toast(status === "active" ? "Misi terbit! 🎉" : "Draft disimpan.", "ok");
      setTitle(""); setDescription(""); setTasks([]); setRewardId(""); setRewardLabel("");
      setStartAt(""); setEndAt(""); setLimit("0"); setRule("all");
      load();
    } catch (e) {
      toast((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(id: string, status: string) {
    if (!user) return;
    try {
      await apiFetch(user, "/api/admin/challenges", { method: "PATCH", body: JSON.stringify({ id, status }) });
      toast(`Status: ${STATUS_LABEL[status]}`, "ok");
      load();
    } catch (e) {
      toast((e as Error).message, "err");
    }
  }

  async function remove(id: string) {
    if (!user || !(await dialogs.confirm("Hapus misi ini?", {title:"Hapus misi", confirmLabel:"Hapus"}))) return;
    try {
      await apiFetch(user, `/api/admin/challenges?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      toast("Misi dihapus.", "ok");
      load();
    } catch (e) {
      toast((e as Error).message, "err");
    }
  }

  if (a.status === "loading") return <div className="skeleton" style={{ height: 300 }} />;
  if (a.status === "anon") return <p className="muted">Silakan masuk terlebih dahulu.</p>;
  if (a.status === "denied") return <div className="card"><h3>Akses ditolak</h3></div>;
  if (a.status === "error") return <p className="muted">Error: {a.message}</p>;

  const reward = rewards.find((r) => r.id === rewardId);

  return (
    <div className="stack">
      <div className="row space">
        <h1>🎯 Misi</h1>
        <Link href="/dashboard" className="btn btn-sm">← Dashboard</Link>
      </div>

      <div className="split">
        <div className="stack">
          <div className="card stack">
            <div className="step"><b>1</b> Dasar</div>
            <label className="field">Judul misi
              <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="mis. Misi Pemula" />
            </label>
            <label className="field">Deskripsi &amp; syarat (opsional)
              <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} rows={2} />
            </label>
          </div>

          <div className="card stack">
            <div className="step"><b>2</b> Tugas</div>
            <div className="field">Tambah dengan sekali klik:
              <div className="chips">
                {TEMPLATES.map((t) => (
                  <button
                    key={t.label}
                    type="button"
                    className="chip"
                    disabled={tasks.length >= 10}
                    onClick={() => setTasks([...tasks, t.make()])}
                  >
                    {t.icon} {t.label}
                  </button>
                ))}
              </div>
            </div>

            {tasks.length === 0 && <p className="small">Belum ada tugas. Pilih salah satu template di atas.</p>}

            {tasks.map((t, i) => {
              const v = VERIF.find((x) => x.id === t.verification)!;
              return (
                <div className="card stack" key={i} style={{ background: "var(--panel-2)", gap: 10 }}>
                  <div className="row space">
                    <b>{v.icon} Tugas {i + 1}</b>
                    <div className="row" style={{ gap: 6 }}>
                      <button type="button" className="btn btn-sm" disabled={i === 0} onClick={() => move(i, -1)}>▲</button>
                      <button type="button" className="btn btn-sm" disabled={i === tasks.length - 1} onClick={() => move(i, 1)}>▼</button>
                      <button type="button" className="btn btn-sm btn-danger" onClick={() => setTasks(tasks.filter((_, x) => x !== i))}>✕</button>
                    </div>
                  </div>
                  <input value={t.title} onChange={(e) => setTask(i, { title: e.target.value })} maxLength={120} placeholder="Judul tugas" />
                  <textarea value={t.instruction} onChange={(e) => setTask(i, { instruction: e.target.value })} maxLength={500} rows={2} placeholder="Instruksi untuk pengguna" />
                  <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))" }}>
                    <input value={t.url} onChange={(e) => setTask(i, { url: e.target.value })} placeholder="Link tujuan (https://...)" />
                    <input value={t.buttonLabel} onChange={(e) => setTask(i, { buttonLabel: e.target.value })} maxLength={40} placeholder="Teks tombol link" />
                  </div>
                  <div className="field">Cara memeriksa
                    <div className="chips">
                      {VERIF.map((x) => (
                        <button type="button" key={x.id} className={`chip ${t.verification === x.id ? "on" : ""}`} onClick={() => setTask(i, { verification: x.id })}>
                          {x.icon} {x.label}
                        </button>
                      ))}
                    </div>
                    <span className="small">{v.help}</span>
                  </div>
                  {t.verification === "code" && (
                    <input value={t.code} onChange={(e) => setTask(i, { code: e.target.value })} maxLength={100} placeholder="Kode jawaban (rahasia)" />
                  )}
                </div>
              );
            })}
          </div>

          <div className="card stack">
            <div className="step"><b>3</b> Hadiah</div>
            <label className="field">Hadiah rahasia (dibuat di menu Hadiah)
              <select value={rewardId} onChange={(e) => setRewardId(e.target.value)}>
                <option value="">Tanpa hadiah</option>
                {rewards.map((r) => (
                  <option key={r.id} value={r.id}>{r.title} (sisa {Math.max(r.stock - r.claimed, 0)})</option>
                ))}
              </select>
            </label>
            <label className="field">Teks hadiah yang tampil publik
              <input value={rewardLabel} onChange={(e) => setRewardLabel(e.target.value)} maxLength={100} placeholder="mis. Voucher spesial" />
            </label>

            <details>
              <summary>Pengaturan lanjutan (jadwal, kuota, aturan selesai)</summary>
              <div className="stack">
                <div className="grid">
                  <label className="field">Mulai
                    <input type="datetime-local" value={startAt} onChange={(e) => setStartAt(e.target.value)} />
                  </label>
                  <label className="field">Berakhir
                    <input type="datetime-local" value={endAt} onChange={(e) => setEndAt(e.target.value)} />
                  </label>
                  <label className="field">Kuota peserta (0 = bebas)
                    <input type="number" min={0} value={limit} onChange={(e) => setLimit(e.target.value)} />
                  </label>
                </div>
                <div className="field">Dianggap selesai bila
                  <div className="chips">
                    <button type="button" className={`chip ${rule === "all" ? "on" : ""}`} onClick={() => setRule("all")}>Semua tugas</button>
                    <button type="button" className={`chip ${rule === "min" ? "on" : ""}`} onClick={() => setRule("min")}>Minimal N tugas</button>
                    {rule === "min" && (
                      <input type="number" min={1} value={minTasks} onChange={(e) => setMinTasks(e.target.value)} style={{ width: 90 }} />
                    )}
                  </div>
                </div>
              </div>
            </details>
          </div>

          <div className="card stack">
            <div className="step"><b>4</b> Terbitkan</div>
            <div className="row">
              <button className="btn btn-primary btn-lg" disabled={busy} onClick={() => save("active")}>🚀 Terbitkan</button>
              <button className="btn" disabled={busy} onClick={() => save("draft")}>Simpan draft</button>
            </div>
            <p className="small">
              Klik tautan bukan bukti follow/like/join. Pakai <b>Bukti</b> bila kamu butuh yang benar-benar diperiksa.
            </p>
          </div>
        </div>

        <div className="sticky">
          <div className="card stack">
            <h2 className="section-title">Pratinjau</h2>
            <b style={{ fontSize: 18 }}>{title || "Judul misi"}</b>
            {description && <p>{description}</p>}
            <div className="stack" style={{ gap: 8 }}>
              {tasks.length === 0 && <p className="small">Tugas akan tampil di sini.</p>}
              {tasks.map((t, i) => (
                <div key={i} className="row" style={{ gap: 8, alignItems: "flex-start" }}>
                  <span>{VERIF.find((x) => x.id === t.verification)!.icon}</span>
                  <span>{t.title || "Tugas baru"}</span>
                </div>
              ))}
            </div>
            {(rewardLabel || reward) && <span className="badge badge-active" style={{ marginBottom: 0 }}>🎁 {rewardLabel || reward?.title}</span>}
            <span className="small">
              {rule === "min" ? `Selesaikan minimal ${minTasks} tugas` : "Selesaikan semua tugas"} · Kuota{" "}
              {Number(limit) > 0 ? limit : "bebas"}
            </span>
          </div>
        </div>
      </div>

      <h2 className="section-title">Misi kamu</h2>
      {items.length === 0 && <p className="muted">Belum ada misi.</p>}
      <div className="stack">
        {items.map((c) => {
          const pct = c.participantLimit > 0 ? Math.min(100, (c.participantCount / c.participantLimit) * 100) : 0;
          return (
            <div className="card stack" key={c.id} style={{ gap: 10 }}>
              <div className="row space">
                <h3 style={{ margin: 0 }}>{c.title}</h3>
                <div className="chips">
                  {(["draft", "active", "paused", "ended", "archived"] as const).map((s) => (
                    <button key={s} className={`chip ${c.status === s ? "on" : ""}`} onClick={() => c.status !== s && changeStatus(c.id, s)}>
                      {STATUS_LABEL[s]}
                    </button>
                  ))}
                </div>
              </div>
              <p className="small" style={{ marginTop: 0 }}>
                {c.taskCount} tugas · {c.participantCount}
                {c.participantLimit > 0 ? `/${c.participantLimit}` : ""} peserta
              </p>
              {c.participantLimit > 0 && <div className="progress"><i style={{ width: `${pct}%` }} /></div>}
              <div className="row">
                <Link href={`/challenges/${c.id}`} className="btn btn-sm">👁 Lihat</Link>
                <button className="btn btn-sm btn-danger" onClick={() => remove(c.id)}>Hapus</button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
