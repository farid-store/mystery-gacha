"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/lib/auth/useAdmin";
import { apiFetch, formatDate } from "@/lib/api";

const TV_SCRIPT_URL =
  "https://www.tradingview.com/script/wBNwPPdk-Golden-Zone-Confluence-SMC-OTE-FVG/";

type SubmissionSource = "challenge" | "vip_indicator" | "pdf_advance";

type S = {
  id: string;
  requestId?: string;
  featureType?: string;
  source?: SubmissionSource;
  userEmail: string | null;
  challengeTitle: string;
  taskTitle: string;
  answer: string;
  tvUsername?: string;
  amount?: number;
  createdAt: string;
};

export default function AdminSubmissionsPage() {
  const a = useAdmin();
  const [items, setItems] = useState<S[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [proofUrl, setProofUrl] = useState<string | null>(null);

  const user = a.status === "admin" ? a.user : null;

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiFetch<{ items: S[] }>(user, "/api/admin/submissions");
      setItems(res.items);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  async function openProof(item: S) {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/admin/pdf/payments/" + encodeURIComponent(item.id) + "/proof", { headers: { Authorization: "Bearer " + token }, cache: "no-store" });
      if (!res.ok) throw new Error(await res.text());
      const blob = await res.blob();
      if (proofUrl) URL.revokeObjectURL(proofUrl);
      setProofUrl(URL.createObjectURL(blob));
    } catch (e) { setMsg((e as Error).message); }
  }
  async function decide(item: S, decision: "approve" | "reject") {
    if (!user) return;
    setBusy(item.id);
    setMsg(null);
    try {
      await apiFetch(user, "/api/admin/submissions", {
        method: "POST",
        body: JSON.stringify({
          id: item.id,
          source: item.source ?? "challenge",
          decision,
          reason: reasons[item.id] ?? "",
        }),
      });
      await load();
    } catch (err) {
      setMsg((err as Error).message);
      await load();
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
        {items.map((s) => {
          const isVip = s.source === "vip_indicator";
          const isPdf = s.source === "pdf_advance";
          const tvName = s.tvUsername || s.answer;
          return (
            <div className="card stack" key={`${s.source ?? "challenge"}-${s.id}`}>
              <div className="row space">
                <h3>{isPdf ? "PDF Module · Advance" : isVip ? "VIP Indicator · TradingView" : s.challengeTitle}</h3>
                <span className="small">{formatDate(s.createdAt)}</span>
              </div>
              <p>
                {isVip
                  ? `Skrip: ${s.taskTitle || "Golden Zone Confluence [SMC · OTE · FVG]"}`
                  : `Tugas: ${s.taskTitle}`}
              </p>
              <p className="small">Jenis verifikasi: <b>{s.featureType ?? s.source ?? "challenge"}</b> · Request ID: <code>{s.requestId ?? s.id}</code></p>
              <p className="small">Pengguna: {s.userEmail ?? "-"}{isPdf ? " · Nominal: Rp " + Number(s.amount ?? 0).toLocaleString("id-ID") : ""}</p>
              <div className="card" style={{ background: "var(--panel-2)", wordBreak: "break-word" }}>
                <p style={{ color: "var(--text)" }}>
                  {isPdf ? <button className="btn btn-outline btn-sm" onClick={() => openProof(s)}>Lihat bukti pembayaran</button> : isVip ? `Username TradingView: ${tvName}` : s.answer}
                </p>
                {isVip && (
                  <p className="small" style={{ marginTop: 6 }}>
                    <a href={TV_SCRIPT_URL} target="_blank" rel="noopener noreferrer">
                      Buka halaman skrip TradingView →
                    </a>
                  </p>
                )}
              </div>
              <label className="field">Alasan (opsional, ikut dikirim ke pengguna bila ditolak)
                <input
                  value={reasons[s.id] ?? ""}
                  maxLength={300}
                  onChange={(e) => setReasons({ ...reasons, [s.id]: e.target.value })}
                />
              </label>
              <div className="row">
                <button className="btn btn-primary" disabled={busy === s.id} onClick={() => decide(s, "approve")}>
                  Setujui
                </button>
                <button className="btn btn-danger" disabled={busy === s.id} onClick={() => decide(s, "reject")}>
                  Tolak
                </button>
              </div>
            </div>
          );
        })}
      </div>
      {proofUrl && <div className="card stack">
        <div className="row space"><b>Bukti pembayaran PDF Advance</b><button className="btn btn-sm" onClick={() => { URL.revokeObjectURL(proofUrl); setProofUrl(null); }}>Tutup</button></div>
        <iframe title="Bukti pembayaran" src={proofUrl} style={{ width: "100%", height: "70vh", background: "#fff", border: 0 }} />
      </div>}
    </div>
  );
}
