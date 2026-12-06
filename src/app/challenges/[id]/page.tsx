"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch, formatDate } from "@/lib/api";

type Task = {
  id: string;
  title: string;
  instruction: string;
  verification: "honor" | "code" | "manual";
  url: string | null;
  buttonLabel: string | null;
};

type Detail = {
  challenge: {
    id: string;
    title: string;
    description: string;
    status: string;
    startAt: string | null;
    endAt: string | null;
    participantLimit: number;
    participantCount: number;
    completionRule: string;
    minTasks: number | null;
    rewardLabel: string;
    tasks: Task[];
  };
  progress: {
    overallStatus: string;
    tasks: Record<string, { status: string; reason?: string }>;
  } | null;
  claim: {
    claimedAt: string;
    rewardTitle: string;
    rewardType: string | null;
    payload: string | null;
    instructions: string;
  } | null;
};

const VERIF_NOTE: Record<string, string> = {
  honor: "Tidak diverifikasi otomatis. Anda menyatakan sudah melakukannya.",
  code: "Masukkan kode yang diminta.",
  manual: "Kirim bukti (teks). Akan direview admin.",
};

export default function ChallengeDetailPage() {
  const params = useParams();
  const id = String(params.id);
  const { user, loading, login } = useAuth();

  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      if (user) {
        setData(await apiFetch<Detail>(user, `/api/challenges/${id}`));
      } else {
        const r = await fetch(`/api/challenges/${id}`);
        if (!r.ok) throw new Error(await r.text());
        setData(await r.json());
      }
    } catch (e) {
      setError((e as Error).message);
    }
  }, [user, id]);

  useEffect(() => {
    if (!loading) load();
  }, [loading, load]);

  async function act(key: string, path: string, body?: unknown) {
    if (!user) return;
    setBusy(key);
    setMsg(null);
    try {
      await apiFetch(user, path, {
        method: "POST",
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      await load();
    } catch (e) {
      setMsg((e as Error).message);
      await load();
    } finally {
      setBusy(null);
    }
  }

  if (error) return <p className="muted">Gagal memuat: {error}</p>;
  if (!data) return <p className="muted">Memuat...</p>;

  const { challenge: c, progress, claim } = data;
  const doneCount = progress ? Object.values(progress.tasks).filter((t) => t.status === "done").length : 0;
  const rule =
    c.completionRule === "min" ? `Selesaikan minimal ${c.minTasks} dari ${c.tasks.length} tugas` : "Selesaikan semua tugas";

  return (
    <div className="stack">
      <div className="row space">
        <h1>{c.title}</h1>
        <Link href="/challenges" className="btn">← Semua challenge</Link>
      </div>

      <div className="card">
        {c.description && <p style={{ marginBottom: 10 }}>{c.description}</p>}
        <p className="small">{rule}</p>
        {c.rewardLabel && <p className="small">Hadiah: {c.rewardLabel}</p>}
        <p className="small">
          Periode: {formatDate(c.startAt)} → {formatDate(c.endAt)} · Peserta: {c.participantCount}
          {c.participantLimit > 0 ? `/${c.participantLimit}` : ""}
        </p>
        <p className="small">Status: {c.status}</p>
      </div>

      {msg && <div className="card"><p style={{ color: "#ff6b76" }}>{msg}</p></div>}

      {!user && !loading && (
        <div className="card stack">
          <p>Masuk untuk mengikuti challenge ini.</p>
          <div><button className="btn btn-primary" onClick={login}>Masuk dengan Google</button></div>
        </div>
      )}

      {user && !progress && (
        <div className="card stack">
          <p>
            {c.status === "active"
              ? "Baca syarat di atas, lalu ikuti challenge untuk mulai mengerjakan tugas."
              : "Challenge ini sedang tidak menerima peserta baru."}
          </p>
          <div>
            <button
              className="btn btn-primary"
              disabled={c.status !== "active" || busy === "join"}
              onClick={() => act("join", `/api/challenges/${id}/join`)}
            >
              {busy === "join" ? "Memproses..." : "Ikuti challenge"}
            </button>
          </div>
        </div>
      )}

      {progress && (
        <>
          <p className="muted">Progres: {doneCount}/{c.tasks.length} tugas selesai</p>
          <div className="stack">
            {c.tasks.map((t, i) => {
              const st = progress.tasks[t.id];
              const status = st?.status;
              const locked = progress.overallStatus === "claimed" || c.status !== "active";
              return (
                <div className="card stack" key={t.id}>
                  <div className="row space">
                    <h3>{i + 1}. {t.title}</h3>
                    {status === "done" && <span className="badge badge-active">Selesai</span>}
                    {status === "submitted" && <span className="badge badge-scheduled">Menunggu review</span>}
                    {status === "rejected" && <span className="badge">Ditolak</span>}
                  </div>
                  {t.instruction && <p>{t.instruction}</p>}
                  {t.url && (
                    <div>
                      <a className="btn" href={t.url} target="_blank" rel="noopener noreferrer">
                        {t.buttonLabel || "Buka tautan"}
                      </a>
                    </div>
                  )}
                  <p className="small">{VERIF_NOTE[t.verification]}</p>
                  {status === "rejected" && st?.reason && (
                    <p className="small" style={{ color: "#ff6b76" }}>Alasan: {st.reason}</p>
                  )}

                  {status !== "done" && status !== "submitted" && !locked && (
                    <div className="stack">
                      {t.verification === "code" && (
                        <input
                          placeholder="Kode"
                          value={answers[t.id] ?? ""}
                          onChange={(e) => setAnswers({ ...answers, [t.id]: e.target.value })}
                        />
                      )}
                      {t.verification === "manual" && (
                        <textarea
                          rows={3}
                          maxLength={500}
                          placeholder="Bukti: username, link, atau keterangan"
                          value={answers[t.id] ?? ""}
                          onChange={(e) => setAnswers({ ...answers, [t.id]: e.target.value })}
                        />
                      )}
                      <div>
                        <button
                          className="btn btn-primary"
                          disabled={busy === t.id}
                          onClick={() =>
                            act(t.id, `/api/challenges/${id}/tasks/${t.id}`, { answer: answers[t.id] ?? "" })
                          }
                        >
                          {busy === t.id
                            ? "Memproses..."
                            : t.verification === "honor"
                            ? "Saya sudah melakukannya"
                            : t.verification === "code"
                            ? "Kirim kode"
                            : "Kirim bukti"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {progress.overallStatus === "completed" && !claim && (
            <div className="card stack">
              <h3>Semua syarat terpenuhi</h3>
              <div>
                <button
                  className="btn btn-primary"
                  disabled={busy === "claim"}
                  onClick={() => act("claim", `/api/challenges/${id}/claim`)}
                >
                  {busy === "claim" ? "Memproses..." : "Klaim hadiah"}
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {claim && (
        <div className="card stack">
          <span className="badge badge-active">Sudah diklaim</span>
          <h3>{claim.rewardTitle}</h3>
          <p className="small">Diklaim: {formatDate(claim.claimedAt)}</p>
          {claim.payload ? (
            <>
              {claim.rewardType === "url" && claim.payload.startsWith("https://") ? (
                <div>
                  <a className="btn btn-primary" href={claim.payload} target="_blank" rel="noopener noreferrer">
                    Buka hadiah
                  </a>
                </div>
              ) : (
                <div className="card" style={{ background: "var(--panel-2)", wordBreak: "break-all" }}>
                  <p style={{ color: "var(--text)" }}>{claim.payload}</p>
                </div>
              )}
              {claim.instructions && <p>{claim.instructions}</p>}
              <p className="small">
                Simpan hadiah ini dengan baik. Masa berlaku dan ketersediaan tautan pihak ketiga dikendalikan penyedianya.
              </p>
            </>
          ) : (
            <p>Klaim Anda tercatat.</p>
          )}
        </div>
      )}
    </div>
  );
}
