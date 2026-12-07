"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useToast } from "@/components/Toast";
import { RarityCard } from "@/components/gacha/RarityCard";
import { apiFetch } from "@/lib/api";
import { isMuted, setMuted, playBlip, playTear, playReveal } from "@/lib/sfx";
import { shareCard } from "@/lib/shareCard";
import {
  DEFAULT_FOIL, MULTI_PULL, RARITIES, RARITY_COLOR, RARITY_LABEL, type Rarity,
} from "@/lib/gacha-constants";

const PackViewer = dynamic(() => import("@/components/gacha/PackViewer"), {
  ssr: false,
  loading: () => <div className="skeleton" style={{ position: "absolute", inset: 0 }} />,
});

type Pkg = {
  id: string;
  name: string;
  description: string;
  cost: number;
  foil: string;
  startAt: string | null;
  endAt: string | null;
  pity: { rarity: Rarity; every: number } | null;
  rates: Record<string, number>;
  items: { title: string; rarity: Rarity; soldOut: boolean }[];
};

type Rw = { id: string; title: string; rarity: Rarity };

type Session = {
  id: string;
  packageId: string;
  packageName: string;
  cost: number;
  count: number;
  reward: Rw;
  rewards: Rw[];
  status: string;
};

type Phase = "idle" | "pulling" | "armed" | "revealing" | "done";

function fmtLeft(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}h ${h}j`;
  if (h > 0) return `${h}j ${m}m`;
  return `${m}m`;
}

export default function GachaPage() {
  const { user, loading, login } = useAuth();
  const toast = useToast();

  const [pkgs, setPkgs] = useState<Pkg[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [credits, setCredits] = useState<number | null>(null);
  const [pity, setPity] = useState<Record<string, number>>({});
  const [session, setSession] = useState<Session | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [lastCount, setLastCount] = useState(1);
  const [viewerKey, setViewerKey] = useState(0);
  const [autoTearKey, setAutoTearKey] = useState(0);
  const [flashKey, setFlashKey] = useState(0);
  const [sheet, setSheet] = useState(false);
  const [showGrid, setShowGrid] = useState(false);
  const [webgl, setWebgl] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [muted, setMutedState] = useState(false);
  const [now, setNow] = useState(() => Date.now());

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
    setMutedState(isMuted());
  }, []);

  // pembaruan hitung mundur
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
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
      const me = await apiFetch<{ credits: number; pending: Session | null; pity: Record<string, number> }>(
        user,
        "/api/gacha/me"
      );
      setCredits(me.credits);
      setPity(me.pity ?? {});
      if (me.pending) {
        setSession(me.pending);
        setSelected(me.pending.packageId);
        setLastCount(me.pending.count || 1);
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

  const pull = useCallback(
    async (count: number) => {
      if (!user || !selected) return;
      playBlip(); // membuka izin audio dari ketukan pengguna
      setLastCount(count);
      setPhase("pulling");
      try {
        const r = await apiFetch<{ session: Session; resumed: boolean }>(user, "/api/gacha/pull", {
          method: "POST",
          body: JSON.stringify({ packageId: selected, requestId: crypto.randomUUID(), count }),
        });
        setSession(r.session);
        setSelected(r.session.packageId);
        setLastCount(r.session.count || count);
        setPhase("armed");
        if (r.resumed) toast("Melanjutkan paket sebelumnya yang belum dibuka.", "info");
        const me = await apiFetch<{ credits: number; pity: Record<string, number> }>(user, "/api/gacha/me");
        setCredits(me.credits);
        setPity(me.pity ?? {});
      } catch (e) {
        toast((e as Error).message, "err");
        setPhase("idle");
      }
    },
    [user, selected, toast]
  );

  const handleTorn = useCallback(() => {
    setPhase("revealing");
    setFlashKey((k) => k + 1);
    const best = sessionRef.current?.reward.rarity ?? "common";
    playTear();
    setTimeout(() => playReveal(best), 450);
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate(best === "legendary" ? [60, 40, 140] : best === "epic" ? [50, 30, 80] : 30);
    }
  }, []);

  const finish = useCallback(async () => {
    setPhase("done");
    const s = sessionRef.current;
    if (s && s.count > 1) setShowGrid(true);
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
    setShowGrid(false);
    setViewerKey((k) => k + 1);
    pull(lastCount);
  }

  async function share() {
    if (!session) return;
    try {
      const r = await shareCard(session.reward.title, session.reward.rarity, session.packageName);
      toast(r === "downloaded" ? "Gambar kartu diunduh 📥" : "Dibagikan! 🎉", "ok");
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return; // dibatalkan pengguna
      toast("Gagal membagikan kartu.", "err");
    }
  }

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    setMutedState(next);
    if (!next) playBlip();
  }

  // Enter / Spasi merobek paket, Esc menutup panel
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSheet(false);
        setShowGrid(false);
      }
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
  const startMs = pkg?.startAt ? Date.parse(pkg.startAt) : null;
  const endMs = pkg?.endAt ? Date.parse(pkg.endAt) : null;
  const upcoming = startMs !== null && now < startMs;
  const ended = endMs !== null && now > endMs;
  const open = !!pkg && !upcoming && !ended;
  const enough1 = (credits ?? 0) >= cost;
  const enough10 = (credits ?? 0) >= cost * MULTI_PULL;
  const rarity = session?.reward.rarity;
  const flashColor = rarity ? RARITY_COLOR[rarity] + "aa" : "#ffffffaa";
  const pityCounter = pkg ? (pity[pkg.id] ?? 0) : 0;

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

  // ringkasan hasil 10x
  const summary =
    session && session.count > 1
      ? RARITIES.slice()
          .reverse()
          .map((r) => ({ r, n: session.rewards.filter((x) => x.rarity === r).length }))
          .filter((x) => x.n > 0)
      : [];

  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="stage">
        {webgl ? (
          <div style={{ position: "absolute", inset: 0 }}>
            <PackViewer
              key={viewerKey}
              armed={phase === "armed"}
              reward={session ? { title: session.reward.title, rarity: session.reward.rarity } : null}
              foil={pkg?.foil ?? DEFAULT_FOIL}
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
          <div className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
            <button className="pill" onClick={toggleMute} aria-label={muted ? "Nyalakan suara" : "Matikan suara"}>
              {muted ? "🔇" : "🔊"}
            </button>
            <button className="pill" onClick={() => setSheet(true)}>ℹ️ Isi & peluang</button>
          </div>
        </div>

        {phase === "armed" && webgl && <div className="hint">👆 Ketuk paket atau geser segel →</div>}
        {phase === "idle" && webgl && user && open && <div className="hint">Putar paket dengan menggeser ✨</div>}

        <div className="stage-bottom">
          {phase === "idle" && !user && (
            <button className="btn btn-primary btn-lg btn-glow" onClick={login}>Masuk untuk bermain</button>
          )}

          {phase === "idle" && user && (
            <>
              <div className="row" style={{ justifyContent: "center" }}>
                <button className="btn btn-primary btn-lg btn-glow" disabled={!open || !enough1} onClick={() => pull(1)}>
                  BUKA · 💎 {cost}
                </button>
                <button
                  className="btn btn-lg"
                  style={{ borderColor: "var(--gold)", color: "var(--gold)" }}
                  disabled={!open || !enough10}
                  onClick={() => pull(MULTI_PULL)}
                >
                  {MULTI_PULL}× · 💎 {cost * MULTI_PULL}
                </button>
              </div>
              {upcoming && startMs && <span className="small">Dibuka dalam {fmtLeft(startMs - now)}.</span>}
              {ended && <span className="small">Paket ini sudah berakhir.</span>}
              {open && !enough1 && <span className="small">Kredit kurang. Ambil check-in harian di menu Bonus.</span>}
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

          {phase === "done" && session && !showGrid && (
            <div className={`result r-${session.reward.rarity}`}>
              <span
                className="badge"
                style={{ background: RARITY_COLOR[session.reward.rarity] + "33", color: RARITY_COLOR[session.reward.rarity], marginBottom: 0 }}
              >
                {RARITY_LABEL[session.reward.rarity]}
                {session.count > 1 ? ` · terbaik dari ${session.count}` : ""}
              </span>
              <b style={{ fontSize: 18 }}>{session.reward.title}</b>
              <div className="row" style={{ justifyContent: "center" }}>
                <button
                  className="btn btn-primary"
                  disabled={(credits ?? 0) < cost * lastCount || !open}
                  onClick={again}
                >
                  Buka lagi {lastCount > 1 ? `${lastCount}×` : ""} · 💎 {cost * lastCount}
                </button>
                <button className="btn" onClick={share}>📤 Bagikan</button>
                {session.count > 1 && <button className="btn" onClick={() => setShowGrid(true)}>Semua hasil</button>}
                <Link href="/collection" className="btn">🃏 Koleksi</Link>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* chips paket + garansi + jadwal */}
      {pkgs.length > 1 && (
        <div className="chips scroll">
          {pkgs.map((p) => {
            const soon = p.startAt && now < Date.parse(p.startAt);
            const left = p.endAt ? Date.parse(p.endAt) - now : null;
            return (
              <button
                key={p.id}
                className={`chip ${p.id === selected ? "on" : ""}`}
                disabled={phase !== "idle" && p.id !== selected}
                onClick={() => setSelected(p.id)}
              >
                <span style={{ width: 10, height: 10, borderRadius: "50%", background: p.foil, display: "inline-block" }} />
                {p.name} · 💎 {p.cost}
                {soon && <span className="muted">· segera</span>}
                {!soon && left !== null && left > 0 && <span className="muted">· ⏳ {fmtLeft(left)}</span>}
              </button>
            );
          })}
        </div>
      )}

      {pkg && (pkg.pity || (endMs && !ended)) && (
        <div className="card stack" style={{ gap: 8 }}>
          {endMs && !ended && <span className="small" style={{ margin: 0 }}>⏳ Paket terbatas: berakhir dalam {fmtLeft(endMs - now)}</span>}
          {pkg.pity && (
            <>
              <div className="row space">
                <b style={{ fontSize: 14 }}>
                  Garansi {RARITY_LABEL[pkg.pity.rarity]}+ dalam {Math.max(pkg.pity.every - pityCounter, 1)} kali buka
                </b>
                <span className="small" style={{ margin: 0 }}>{Math.min(pityCounter, pkg.pity.every)}/{pkg.pity.every}</span>
              </div>
              <div className="progress">
                <i style={{ width: `${Math.min(100, (pityCounter / pkg.pity.every) * 100)}%`, background: RARITY_COLOR[pkg.pity.rarity] }} />
              </div>
            </>
          )}
        </div>
      )}

      {/* panel isi & peluang */}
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
              {pkg.pity && (
                <p className="small" style={{ margin: 0 }}>
                  Garansi: setiap {pkg.pity.every} kali buka, minimal 1 kartu {RARITY_LABEL[pkg.pity.rarity]} atau lebih langka
                  dijamin keluar. Hitungannya tersimpan per akun dan berlaku juga untuk pembukaan {MULTI_PULL}×.
                </p>
              )}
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

      {/* hasil 10x */}
      {showGrid && session && session.count > 1 && (
        <div className="modal-back" onClick={() => setShowGrid(false)}>
          <div className="modal stack" onClick={(e) => e.stopPropagation()}>
            <div className="row space">
              <h2>Hasil {session.count}×</h2>
              <button className="btn btn-sm" onClick={() => setShowGrid(false)}>✕</button>
            </div>
            <div className="row" style={{ gap: 6 }}>
              {summary.map(({ r, n }) => (
                <span key={r} className="badge" style={{ background: RARITY_COLOR[r] + "33", color: RARITY_COLOR[r], marginBottom: 0 }}>
                  {n}× {RARITY_LABEL[r]}
                </span>
              ))}
            </div>
            <div className="cards-grid sm">
              {session.rewards.map((r, i) => (
                <RarityCard key={i} title={r.title} rarity={r.rarity} delay={i * 90} />
              ))}
            </div>
            <div className="row" style={{ justifyContent: "center" }}>
              <button
                className="btn btn-primary"
                disabled={(credits ?? 0) < cost * lastCount || !open}
                onClick={again}
              >
                Buka lagi {lastCount}× · 💎 {cost * lastCount}
              </button>
              <button className="btn" onClick={share}>📤 Bagikan terbaik</button>
              <Link href="/collection" className="btn">🃏 Koleksi</Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
