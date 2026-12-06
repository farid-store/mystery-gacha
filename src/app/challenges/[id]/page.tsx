"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useToast } from "@/components/Toast";
import { RewardView } from "@/components/RewardView";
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
  honor: "Tidak diverifikasi otomatis. Kamu menyatakan sudah melakukannya.",
  code: "Masukkan kode yang diminta.",
  manual: "Kirim bukti (teks). Akan direview admin.",
};

export default function ChallengeDetailPage() {
  const params = useParams();
  const id = String(params.id);
  const { user, loading, login } = useAuth();
  const toast = useToast();

  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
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

  async function act(key: string, path: string, body?: unknown, okMsg?: string) {
    if (!user) return;
    setBusy(key);
    try {
      await apiFetch(user, path, {
        method: "POST",
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      if (okMsg) toast(okMsg, "ok");
    } catch (e) {
      toast((e as Error).message, "err");
    } finally {
      await load();
      setBusy(null);
    }
  }

  if (error) return <p className="muted">Gagal memuat: {error}</p>;
  if (!data) return <div className="skeleton" style={{ height: 300 }} />;

  const { challenge: c, progress, claim } = data;
  const doneCount = progress ? Object.values(progress.tasks).filter((t) => t.status === "done").length : 0;
  const need = c.completionRule === "min" ? (c.minTasks ?? c.tasks.length) : c.tasks.length;
  const pct = need > 0 ? Math.min(100, Math.round((doneCount / need) * 100)) : 0;
  const rule =
    c.completionRule === "min" ? `Selesaikan minimal ${c.minTasks} dari ${c.tasks.length} tugas` : "Selesaikan semua tugas";

  return (
    <div className="stack">
      <div className="row space">
        <h1>{c.title}</h1>
        <Link href="/challenges" className="btn btn-sm">← Semua misi</Link>
      </div>

      <div className="card stack" style={{ gap: 10 }}>
        {c.description && <p style={{ color: "var(--text)" }}>{c.description}</p>}
        <div className="row">
          {c.rewardLabel && <span className="badge badge-active" style={{ marginBottom: 0 }}>🎁 {c.rewardLabel}</span>}
          <span className="small" style={{ margin: 0 }}>{rule}</span>
        </div>
        <p className="small" style={{ margin: 0 }}>
          Periode: {formatDate(c.startAt)} → {formatDate(c.endAt)} · Peserta: {c.participantCount}
          {c.participantLimit > 0 ? `/${c.participantLimit}` : ""}
        </p>
        {progress && (
          <>
            <div className="progress"><i style={{ width: `${pct}%` }} /></div>
            <span className="small" style={{ margin: 0 }}>{doneCount}/{need} tugas selesai</span>
          </>
        )}
      </div>

      {!user && !loading && (
        <div className="card stack">
          <p>Masuk untuk mengikuti misi ini.</p>
          <div><button className="btn btn-primary" onClick={login}>Masuk dengan Google</button></div>
        </div>
      )}

      {user && !progress && (
        <div className="card stack" style={{ textAlign: "center" }}>
          <p>
            {c.status === "active"
              ? "Baca syaratnya, lalu ikuti misi untuk mulai mengerjakan tugas."
              : "Misi ini sedang tidak menerima peserta baru."}
          </p>
          <div>
            <button
              className="btn btn-primary btn-lg btn-glow"
              disabled={c.status !== "active" || busy === "join"}
              onClick={() => act("join", `/api/challenges/${id}/join`, undefined, "Kamu bergabung! 🎯")}
            >
              {busy === "join" ? "Memproses..." : "Ikuti misi"}
            </button>
          </div>
        </div>
      )}

      {progress && (
        <div className="stack">
          {c.tasks.map((t, i) => {
            const st = progress.tasks[t.id];
            const status = st?.status;
            const locked = progress.overallStatus === "claimed" || c.status !== "active";
            return (
              <div className="card stack" key={t.id} style={{ borderColor: status === "done" ? "var(--green)" : undefined }}>
                <div className="row space">
                  <h3 style={{ margin: 0 }}>{status === "done" ? "✅" : `${i + 1}.`} {t.title}</h3>
                  {status === "submitted" && <span className="badge badge-scheduled" style={{ marginBottom: 0 }}>Menunggu review</span>}
                  {status === "rejected" && <span className="badge" style={{ marginBottom: 0 }}>Ditolak</span>}
                </div>
                {t.instruction && <p>{t.instruction}</p>}
                {t.url && (
                  <div>
                    <a className="btn btn-sm" href={t.url} target="_blank" rel="noopener noreferrer">
                      🔗 {t.buttonLabel || "Buka tautan"}
                    </a>
                  </div>
                )}
                {status !== "done" && <p className="small" style={{ margin: 0 }}>{VERIF_NOTE[t.verification]}</p>}
                {status === "rejected" && st?.reason && (
                  <p className="small" style={{ margin: 0, color: "#ff6b76" }}>Alasan: {st.reason}</p>
                )}

                {status !== "done" && status !== "submitted" && !locked && (
                  <div className="stack" style={{ gap: 10 }}>
                    {t.verification === "code" && (
                      <input placeholder="Kode" value={answers[t.id] ?? ""} onChange={(e) => setAnswers({ ...answers, [t.id]: e.target.value })} />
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
                        onClick={() => act(t.id, `/api/challenges/${id}/tasks/${t.id}`, { answer: answers[t.id] ?? "" }, t.verification === "manual" ? "Bukti terkirim! ⏳" : "Tugas selesai! ✅")}
                      >
                        {busy === t.id ? "Memproses..." : t.verification === "honor" ? "Saya sudah melakukannya" : t.verification === "code" ? "Kirim kode" : "Kirim bukti"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {progress.overallStatus === "completed" && !claim && (
            <div className="card stack" style={{ textAlign: "center", borderColor: "var(--red-hot)" }}>
              <h3>🎉 Semua syarat terpenuhi!</h3>
              <div>
                <button
                  className="btn btn-primary btn-lg btn-glow"
                  disabled={busy === "claim"}
                  onClick={() => act("claim", `/api/challenges/${id}/claim`, undefined, "Hadiah diklaim! 🎁")}
                >
                  {busy === "claim" ? "Memproses..." : "Klaim hadiah"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {claim && (
        <div className="card stack">
          <span className="badge badge-active" style={{ marginBottom: 0, justifySelf: "start" }}>Sudah diklaim ✓</span>
          <h3>{claim.rewardTitle}</h3>
          <p className="small" style={{ margin: 0 }}>Diklaim: {formatDate(claim.claimedAt)}</p>
          <RewardView type={claim.rewardType} payload={claim.payload} instructions={claim.instructions} />
        </div>
      )}
    </div>
  );
}
