"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";
import { RARITIES, RARITY_COLOR, RARITY_LABEL, type Rarity } from "@/lib/gacha-constants";

const PackViewer = dynamic(() => import("@/components/gacha/PackViewer"), {
  ssr: false,
  loading: () => <p className="muted">Memuat paket 3D...</p>,
});

type Pkg = {
  id: string;
  name: string;
  description: string;
  cost: number;
  rates: Record<string, number>;
  items: { title: string; rarity: Rarity; soldOut: boolean }[];
};

type Session = {
  id: string;
  packageId: string;
  packageName: string;
  cost: number;
  reward: { id: string; title: string; rarity: Rarity };
  status: string;
};

type Phase = "idle" | "pulling" | "armed" | "revealing" | "done";

export default function GachaPage() {
  const { user, loading, login } = useAuth();

  const [pkgs, setPkgs] = useState<Pkg[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [credits, setCredits] = useState<number | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [viewerKey, setViewerKey] = useState(0);
  const [autoTearKey, setAutoTearKey] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const [webgl, setWebgl] = useState(true);
  const [reduced, setReduced] = useState(false);
  const sessionRef = useRef<Session | null>(null);
  sessionRef.current = session;

  useEffect(() => {
    try {
      const c = document.createElement("canvas");
      setWebgl(!!(c.getContext("webgl2") || c.getContext("webgl")));
    } catch {
      setWebgl(false);
    }
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  useEffect(() => {
    fetch("/api/gacha/packages")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`Error ${r.status}`))))
      .then((d: { items: Pkg[] }) => {
        setPkgs(d.items);
        setSelected((cur) => cur ?? d.items[0]?.id ?? null);
      })
      .catch((e) => setMsg(e.message));
  }, []);

  const loadMe = useCallback(async () => {
    if (!user) return;
    try {
      const me = await apiFetch<{ credits: number; pending: Session | null }>(user, "/api/gacha/me");
      setCredits(me.credits);
      if (me.pending) {
        // Pulihkan sesi yang belum dibuka (tanpa undian ulang)
        setSession(me.pending);
        setSelected(me.pending.packageId);
        setPhase("armed");
        setMsg("Paket sebelumnya belum dibuka. Silakan lanjutkan.");
      }
    } catch (e) {
      setMsg((e as Error).message);
    }
  }, [user]);

  useEffect(() => {
    loadMe();
  }, [loadMe]);

  async function pull() {
    if (!user || !selected) return;
    setPhase("pulling");
    setMsg(null);
    try {
      const r = await apiFetch<{ session: Session; resumed: boolean }>(user, "/api/gacha/pull", {
        method: "POST",
        body: JSON.stringify({ packageId: selected, requestId: crypto.randomUUID() }),
      });
      setSession(r.session);
      setSelected(r.session.packageId);
      setPhase("armed");
      if (r.resumed) setMsg("Melanjutkan paket sebelumnya yang belum dibuka.");
      const me = await apiFetch<{ credits: number }>(user, "/api/gacha/me");
      setCredits(me.credits);
    } catch (e) {
      setMsg((e as Error).message);
      setPhase("idle");
    }
  }

  const finish = useCallback(async () => {
    setPhase("done");
    const s = sessionRef.current;
    if (!user || !s) return;
    try {
      await apiFetch(user, "/api/gacha/open", {
        method: "POST",
        body: JSON.stringify({ sessionId: s.id }),
      });
    } catch {
      setMsg("Hasil sudah tercatat, tetapi status pembukaan gagal disimpan. Tidak memengaruhi hadiah Anda.");
    }
  }, [user]);

  function again() {
    setSession(null);
    setPhase("idle");
    setMsg(null);
    setViewerKey((k) => k + 1);
  }

  const pkg = pkgs?.find((p) => p.id === selected) ?? null;
  const locked = phase !== "idle";
  const canPull = !!user && !!pkg && phase === "idle" && (credits ?? 0) >= pkg.cost;

  return (
    <div className="stack">
      <div className="row space">
        <h1>Gacha</h1>
        {user && credits !== null && <span className="badge badge-active">Kredit: {credits}</span>}
      </div>

      {msg && <div className="card"><p style={{ color: "#ff6b76" }}>{msg}</p></div>}

      {pkgs && pkgs.length === 0 && (
        <div className="card"><p>Belum ada paket gacha yang tersedia.</p></div>
      )}

      {pkgs && pkgs.length > 0 && (
        <>
          <div className="row">
            {pkgs.map((p) => (
              <button
                key={p.id}
                className={`btn ${p.id === selected ? "btn-primary" : ""}`}
                disabled={locked && p.id !== selected}
                onClick={() => setSelected(p.id)}
              >
                {p.name} · {p.cost}
              </button>
            ))}
          </div>

          {webgl ? (
            <PackViewer
              key={viewerKey}
              armed={phase === "armed"}
              reward={session ? { title: session.reward.title, rarity: session.reward.rarity } : null}
              autoTearKey={autoTearKey}
              reducedMotion={reduced}
              onTorn={() => setPhase("revealing")}
              onRevealed={finish}
            />
          ) : (
            <div className="card stack">
              <p>Browser Anda tidak mendukung WebGL, jadi pratinjau 3D tidak tersedia. Pembukaan paket tetap berfungsi.</p>
              {phase === "armed" && session && (
                <div><button className="btn btn-primary" onClick={finish}>Buka paket</button></div>
              )}
            </div>
          )}

          <div className="card stack">
            {phase === "idle" && (
              <>
                {pkg?.description && <p>{pkg.description}</p>}
                {!user && !loading ? (
                  <div><button className="btn btn-primary" onClick={login}>Masuk untuk membuka paket</button></div>
                ) : (
                  <div className="row">
                    <button className="btn btn-primary" disabled={!canPull} onClick={pull}>
                      Buka paket ({pkg?.cost ?? 0} kredit)
                    </button>
                    {user && pkg && (credits ?? 0) < pkg.cost && (
                      <span className="small">Kredit tidak cukup.</span>
                    )}
                  </div>
                )}
              </>
            )}

            {phase === "pulling" && <p className="muted">Mengundi di server...</p>}

            {phase === "armed" && (
              <>
                <p>Hasil sudah ditentukan server. Tarik segel di bagian atas paket ke kanan, atau tekan tombol.</p>
                <div><button className="btn btn-primary" onClick={() => setAutoTearKey((k) => k + 1)}>Robek paket</button></div>
              </>
            )}

            {phase === "revealing" && <p className="muted">Membuka...</p>}

            {phase === "done" && session && (
              <>
                <span
                  className="badge"
                  style={{ background: RARITY_COLOR[session.reward.rarity] + "33", color: RARITY_COLOR[session.reward.rarity] }}
                >
                  {RARITY_LABEL[session.reward.rarity]}
                </span>
                <h3>{session.reward.title}</h3>
                <p>Tersimpan di Koleksi Anda.</p>
                <div className="row">
                  <button className="btn btn-primary" onClick={again}>Buka lagi</button>
                  <a className="btn" href="/collection">Lihat koleksi</a>
                </div>
              </>
            )}
          </div>

          {pkg && (
            <div className="card stack">
              <h3>Peluang paket {pkg.name}</h3>
              <div className="row">
                {RARITIES.filter((r) => pkg.rates[r] !== undefined).map((r) => (
                  <span key={r} className="badge" style={{ background: RARITY_COLOR[r] + "33", color: RARITY_COLOR[r] }}>
                    {RARITY_LABEL[r]} {pkg.rates[r]}%
                  </span>
                ))}
              </div>
              <p className="small">
                Peluang dihitung dari item yang masih tersedia. Hasil diundi di server, tidak bisa diubah dari perangkat Anda.
                Kredit hanya bersifat virtual dan tidak bernilai uang.
              </p>
              <p className="small">
                Isi: {pkg.items.map((i) => i.title + (i.soldOut ? " (habis)" : "")).join(", ")}
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
