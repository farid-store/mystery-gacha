"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useToast } from "@/components/Toast";
import { apiFetch } from "@/lib/api";
import { BRAND, LEVEL_RANK, levelInfo, type LevelKey } from "@/lib/brand";
import { MODULES } from "@/terminal/meta";

export default function TerminalHubPage() {
  const { user, loading, login } = useAuth();
  const toast = useToast();
  const [level, setLevel] = useState<LevelKey>("member");
  const [isAdmin, setIsAdmin] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    apiFetch<{ level: LevelKey; isAdmin: boolean }>(user, "/api/member/me")
      .then((m) => {
        setLevel(m.level);
        setIsAdmin(m.isAdmin);
      })
      .catch(() => {});
  }, [user]);

  async function open(key: string) {
    if (!user) return;
    setBusy(key);
    try {
      // pastikan cookie sesi server sudah terpasang sebelum membuka modul
      const token = await user.getIdToken();
      const r = await fetch("/api/session", { method: "POST", headers: { Authorization: `Bearer ${token}` } });
      if (!r.ok) throw new Error("Gagal menyiapkan sesi. Coba lagi.");
      window.location.href = `/t/${key}`;
    } catch (e) {
      toast((e as Error).message, "err");
      setBusy(null);
    }
  }

  const ready = MODULES.filter((m) => m.ready);
  const soon = MODULES.filter((m) => !m.ready);

  return (
    <div className="stack">
      <div>
        <h1>🛠 Alat Trading</h1>
        <p className="small" style={{ marginTop: 2 }}>
          Fitur dari terminal {BRAND.name}, dipindahkan satu per satu ke sini. Akses diatur menurut levelmu.
        </p>
      </div>

      {!loading && !user && (
        <div className="card stack" style={{ textAlign: "center" }}>
          <p>Masuk dengan Google untuk membuka alat trading.</p>
          <div><button className="btn btn-primary btn-lg" onClick={login}>Masuk dengan Google</button></div>
        </div>
      )}

      <div className="grid">
        {ready.map((m) => {
          const locked = !isAdmin && LEVEL_RANK[level] < LEVEL_RANK[m.minLevel];
          const need = levelInfo(m.minLevel);
          return (
            <div className="card stack" key={m.key} style={{ gap: 10 }}>
              <div className="row space">
                <span style={{ fontSize: 34 }}>{m.icon}</span>
                <span className="badge" style={{ marginBottom: 0, color: need.color }}>
                  {need.icon} {need.name}+
                </span>
              </div>
              <h3 style={{ margin: 0 }}>{m.title}</h3>
              <p>{m.desc}</p>
              {!user ? (
                <button className="btn" onClick={login}>Masuk untuk membuka</button>
              ) : locked ? (
                <Link href="/member" className="btn">🔒 Butuh level {need.name}</Link>
              ) : (
                <button className="btn btn-primary" disabled={busy === m.key} onClick={() => open(m.key)}>
                  {busy === m.key ? "Membuka…" : "Buka"}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {soon.length > 0 && (
        <>
          <h2 className="section-title">Segera dipindahkan</h2>
          <div className="grid">
            {soon.map((m) => (
              <div className="card stack" key={m.key} style={{ gap: 8, opacity: 0.7 }}>
                <div className="row space">
                  <span style={{ fontSize: 28 }}>{m.icon}</span>
                  <span className="badge badge-scheduled" style={{ marginBottom: 0 }}>Segera</span>
                </div>
                <h3 style={{ margin: 0 }}>{m.title}</h3>
                <p>{m.desc}</p>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="card row space">
        <div>
          <b>Terminal lengkap (versi lama)</b>
          <p className="small" style={{ margin: 0 }}>Selama porting berjalan, semua fitur tetap bisa dibuka di sana.</p>
        </div>
        <a className="btn" href={BRAND.terminalUrl} target="_blank" rel="noopener noreferrer">Buka ↗</a>
      </div>
    </div>
  );
}
