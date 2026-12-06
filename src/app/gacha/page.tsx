"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useToast } from "@/components/Toast";
import { RarityCard } from "@/components/gacha/RarityCard";
import { apiFetch } from "@/lib/api";
import { RARITIES, RARITY_COLOR, RARITY_LABEL, type Rarity } from "@/lib/gacha-constants";

const PackViewer = dynamic(() => import("@/components/gacha/PackViewer"), {
  ssr: false,
  loading: () => <div className="skeleton" style={{ position: "absolute", inset: 0 }} />,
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
  const toast = useToast();

  const [pkgs, setPkgs] = useState<Pkg[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [credits, setCredits] = useState<number | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [viewerKey, setViewerKey] = useState(0);
  const [autoTearKey, setAutoTearKey] = useState(0);
  const [flashKey, setFlashKey] = useState(0);
  const [sheet, setSheet] = useState(false);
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
      .catch((e) => toast(e.message, "err"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadMe = useCallback(async () => {
    if (!user) return;
    try {
      const me = await apiFetch<{ credits: number; pending: Session | null }>(user, "/api/gacha/me");
      setCredits(me.credits);
      if (me.pending) {
        setSession(me.pending);
        setSelected(me.pending.packageId);
        setPhase("armed");
        toast("Ada paket yang belum dibuka. Lanjutkan!", "info");
      }
    } catch (e) {
      toast((e as Error).message, "err");
    }
  }, [user, toast]);

  useEffect(() => {
    loadMe();
  }, [loadMe]);

  const pull = useCallback(async () => {
    if (!user || !selected) return;
    setPhase("pulling");
    try {
      const r = await apiFetch<{ session: Session; resumed: boolean }>(user, "/api/gacha/pull", {
        method: "POST",
        body: JSON.stringify({ packageId: selected, requestId: crypto.randomUUID() }),
      });
      setSession(r.session);
      setSelected(r.session.packageId);
      setPhase("armed");
      if (r.resumed) toast("Melanjutkan paket sebelumnya yang belum dibuka.", "info");
      const me = await apiFetch<{ credits: number }>(user, "/api/gacha/me");
      setCredits(me.credits);
    } catch (e) {
      toast((e as Error).message, "err");
      setPhase("idle");
    }
  }, [user, selected, toast]);

  const handleTorn = useCallback(() => {
    setPhase("revealing");
    setFlashKey((k) => k + 1);
    const r = sessionRef.current?.reward.rarity;
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate(r === "legendary" ? [60, 40, 140] : r === "epic" ? [50, 30, 80] : 30);
    }
  }, []);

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
      toast("Hadiahmu aman, tapi status pembukaan gagal disimpan.", "err");
    }
  }, [user, toast]);

  function again() {
    setSession(null);
    setViewerKey((k) => k + 1);
    pull(); // satu ketukan: langsung undi paket berikutnya
  }

  // Enter / Spasi merobek paket, Esc menutup panel
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSheet(false);
      if (phase === "armed" && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        setAutoTearKey((k) => k + 1);
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [phase]);

  const pkg = pkgs?.find((p) => p.id === selected) ?? null;
  const cost = pkg?.cost ?? 0;
  const enough = (credits ?? 0) >= cost;
  const rarity = session?.reward.rarity;
  const flashColor = rarity ? RARITY_COLOR[rarity] + "aa" : "#ffffffaa";

  if (!pkgs) return <div className="skeleton" style={{ height: 520 }} />;

  if (pkgs.length === 0) {
    return (
      <div className="card stack" style={{ textAlign: "center", padding: 32 }}>
        <div style={{ fontSize: 48 }}>🎁</div>
        <h2>Belum ada paket</h2>
        <p>Admin belum menerbitkan paket gacha. Cek lagi sebentar lagi!</p>
      </div>
    );
  }

  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="stage">
        {webgl ? (
          <div style={{ position: "absolute", inset: 0 }}>
            <PackViewer
              key={viewerKey}
              armed={phase === "armed"}
              reward={session ? { title: session.reward.title, rarity: session.reward.rarity } : null}
              autoTearKey={autoTearKey}
              reducedMotion={reduced}
              onTorn={handleTorn}
              onRevealed={finish}
            />
          </div>
        ) : (
          <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>
            <div className="floatpack" style={{ margin: 0 }} />
          </div>
        )}

        {flashKey > 0 && (
          <div key={flashKey} className="flash" style={{ "--fc": flashColor } as React.CSSProperties} />
        )}

        <div className="stage-top">
          <span className="pill">💎 {user ? (credits ?? "…") : "—"}</span>
          <button className="pill" onClick={() => setSheet(true)}>ℹ️ Isi & peluang</button>
        </div>

        {phase === "armed" && webgl && <div className="hint">👆 Ketuk paket atau geser segel →</div>}
        {phase === "idle" && webgl && user && <div className="hint">Putar paket dengan menggeser ✨</div>}

        <div className="stage-bottom">
          {phase === "idle" && !user && (
            <button className="btn btn-primary btn-lg btn-glow" onClick={login}>Masuk untuk bermain</button>
          )}

          {phase === "idle" && user && (
            <>
              <button className="btn btn-primary btn-lg btn-glow" disabled={!pkg || !enough} onClick={pull}>
                BUKA PAKET · 💎 {cost}
              </button>
              {!enough && <span className="small">Kredit kurang. Hubungi admin untuk menambah kredit.</span>}
            </>
          )}

          {phase === "pulling" && (
            <div className="row" style={{ padding: 14 }}>
              <span className="spinner" /> <b>Mengundi di server…</b>
            </div>
          )}

          {phase === "armed" && !webgl && (
            <button className="btn btn-primary btn-lg btn-glow" onClick={() => { handleTorn(); finish(); }}>
              Buka paket
            </button>
          )}

          {phase === "done" && session && (
            <div className={`result r-${session.reward.rarity}`}>
              <span className="badge" style={{ background: RARITY_COLOR[session.reward.rarity] + "33", color: RARITY_COLOR[session.reward.rarity], marginBottom: 0 }}>
                {RARITY_LABEL[session.reward.rarity]}
              </span>
              <b style={{ fontSize: 18 }}>{session.reward.title}</b>
              <div className="row" style={{ justifyContent: "center" }}>
                <button className="btn btn-primary" disabled={!enough} onClick={again}>
                  Buka lagi · 💎 {cost}
                </button>
                <Link href="/collection" className="btn">🃏 Koleksi</Link>
              </div>
              {!enough && <span className="small">Kredit tidak cukup untuk membuka lagi.</span>}
            </div>
          )}
        </div>
      </div>

      {pkgs.length > 1 && (
        <div className="chips scroll">
          {pkgs.map((p) => (
            <button
              key={p.id}
              className={`chip ${p.id === selected ? "on" : ""}`}
              disabled={phase !== "idle" && p.id !== selected}
              onClick={() => setSelected(p.id)}
            >
              🎁 {p.name} · 💎 {p.cost}
            </button>
          ))}
        </div>
      )}

      {sheet && pkg && (
        <div className="modal-back" onClick={() => setSheet(false)}>
          <div className="modal stack" onClick={(e) => e.stopPropagation()}>
            <div className="row space">
              <h2>{pkg.name}</h2>
              <button className="btn btn-sm" onClick={() => setSheet(false)}>✕</button>
            </div>
            {pkg.description && <p className="muted">{pkg.description}</p>}

            <div className="stack" style={{ gap: 8 }}>
              <div className="odds">
                {RARITIES.filter((r) => pkg.rates[r] !== undefined).map((r) => (
                  <i key={r} style={{ width: `${pkg.rates[r]}%`, background: RARITY_COLOR[r] }} />
                ))}
              </div>
              <div className="row odds-labels" style={{ gap: 6 }}>
                {RARITIES.filter((r) => pkg.rates[r] !== undefined).map((r) => (
                  <span key={r} className="badge" style={{ background: RARITY_COLOR[r] + "33", color: RARITY_COLOR[r] }}>
                    {RARITY_LABEL[r]} {pkg.rates[r]}%
                  </span>
                ))}
              </div>
            </div>

            <div className="cards-grid sm">
              {pkg.items.map((it, i) => (
                <RarityCard
                  key={i}
                  title={it.title}
                  rarity={it.rarity}
                  soldOut={it.soldOut}
                  sub={it.soldOut ? "Habis" : undefined}
                  delay={i * 30}
                />
              ))}
            </div>

            <p className="small">
              Hasil diundi di server dan tidak bisa diubah dari perangkatmu. Kredit hanya bersifat virtual dan
              tidak bernilai uang.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
