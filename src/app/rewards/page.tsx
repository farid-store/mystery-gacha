"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useToast } from "@/components/Toast";
import { RewardView } from "@/components/RewardView";
import { RarityCard } from "@/components/gacha/RarityCard";
import { apiFetch } from "@/lib/api";
import type { Rarity } from "@/lib/gacha-constants";

type Daily = { claimedToday: boolean; streak: number; rewards: number[]; nextReward: number };
type Ref = { code: string; count: number; canApply: boolean; bonus: number; windowDays: number; max: number };
type Red = {
  id: string;
  title: string;
  description: string;
  rewardLabel: string;
  type: string;
  packageName: string;
  entryTitle: string | null;
  entryRarity: Rarity | null;
  progress: { have: number; need: number; eligible: boolean };
  claimed: { claimedAt: string; rewardType: string | null; payload: string | null; instructions: string } | null;
};

export default function BonusPage() {
  const { user, loading, login } = useAuth();
  const toast = useToast();

  const [credits, setCredits] = useState<number | null>(null);
  const [daily, setDaily] = useState<Daily | null>(null);
  const [ref, setRef] = useState<Ref | null>(null);
  const [reds, setReds] = useState<Red[] | null>(null);
  const [promo, setPromo] = useState("");
  const [refInput, setRefInput] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const [me, d, r, rd] = await Promise.all([
        apiFetch<{ credits: number }>(user, "/api/gacha/me"),
        apiFetch<Daily>(user, "/api/credits/daily"),
        apiFetch<Ref>(user, "/api/referral"),
        apiFetch<{ items: Red[] }>(user, "/api/redemptions"),
      ]);
      setCredits(me.credits);
      setDaily(d);
      setRef(r);
      setReds(rd.items);
    } catch (e) {
      toast((e as Error).message, "err");
    }
  }, [user, toast]);

  useEffect(() => {
    load();
  }, [load]);

  async function run<T>(key: string, fn: () => Promise<T>, ok: (r: T) => string) {
    setBusy(key);
    try {
      const r = await fn();
      toast(ok(r), "ok");
      await load();
    } catch (e) {
      toast((e as Error).message, "err");
    } finally {
      setBusy(null);
    }
  }

  const checkin = () =>
    user && run("daily", () => apiFetch<{ reward: number; streak: number }>(user, "/api/credits/daily", { method: "POST" }),
      (r) => `+${r.reward} kredit! Streak ${r.streak} hari 🔥`);

  const redeemPromo = () =>
    user && run("promo", () => apiFetch<{ credits: number }>(user, "/api/credits/promo", { method: "POST", body: JSON.stringify({ code: promo }) }),
      (r) => { setPromo(""); return `Kode berhasil! +${r.credits} kredit 🎉`; });

  const applyRef = () =>
    user && run("ref", () => apiFetch<{ bonus: number }>(user, "/api/referral", { method: "POST", body: JSON.stringify({ code: refInput }) }),
      (r) => { setRefInput(""); return `Kode teman dipakai! +${r.bonus} kredit 🎉`; });

  const redeem = (id: string) =>
    user && run(`red-${id}`, () => apiFetch(user, `/api/redemptions/${id}/claim`, { method: "POST" }), () => "Hadiah berhasil ditukar! 🎁");

  async function share() {
    if (!ref) return;
    const text = `Main Mystery Gacha yuk! Pakai kode referralku ${ref.code} dan dapat +${ref.bonus} kredit.`;
    const url = typeof window !== "undefined" ? window.location.origin : "";
    try {
      if (navigator.share) await navigator.share({ title: "Mystery Gacha", text, url });
      else {
        await navigator.clipboard.writeText(`${text} ${url}`);
        toast("Teks ajakan disalin! 📋", "ok");
      }
    } catch {
      /* dibatalkan */
    }
  }

  if (loading) return <div className="skeleton" style={{ height: 300 }} />;
  if (!user) {
    return (
      <div className="card stack" style={{ textAlign: "center", padding: 32 }}>
        <div style={{ fontSize: 48 }}>💎</div>
        <h2>Bonus &amp; Kredit</h2>
        <p>Masuk untuk check-in harian, kode promo, dan menukar kartu dengan hadiah.</p>
        <div><button className="btn btn-primary btn-lg" onClick={login}>Masuk dengan Google</button></div>
      </div>
    );
  }

  const filled = daily ? (daily.claimedToday ? ((daily.streak - 1) % 7) + 1 : daily.streak % 7) : 0;

  return (
    <div className="stack">
      <div className="row space">
        <h1>💎 Bonus</h1>
        <span className="pill">Saldo: {credits ?? "…"}</span>
      </div>

      {/* check-in */}
      <div className="card stack">
        <div className="row space">
          <h2>Check-in harian</h2>
          {daily && <span className="badge" style={{ marginBottom: 0 }}>🔥 Streak {daily.streak}</span>}
        </div>
        <div className="grid" style={{ gridTemplateColumns: "repeat(7, 1fr)", gap: 6 }}>
          {(daily?.rewards ?? []).map((r, i) => {
            const done = i < filled;
            const today = !daily!.claimedToday && i === filled;
            return (
              <div
                key={i}
                style={{
                  textAlign: "center", padding: "10px 2px", borderRadius: 12, fontWeight: 800, fontSize: 13,
                  border: `1px solid ${today ? "var(--red-hot)" : "var(--line)"}`,
                  background: done ? "rgba(47,191,113,.15)" : "var(--panel-2)",
                  color: done ? "var(--green)" : "var(--text)",
                }}
              >
                <div className="small" style={{ margin: 0 }}>H{i + 1}</div>
                <div>{done ? "✓" : `💎${r}`}</div>
              </div>
            );
          })}
        </div>
        <button
          className={`btn btn-primary btn-lg ${daily && !daily.claimedToday ? "btn-glow" : ""}`}
          disabled={!daily || daily.claimedToday || busy === "daily"}
          onClick={checkin}
        >
          {daily?.claimedToday ? "Sudah check-in hari ini ✓" : `Check-in · +${daily?.nextReward ?? 0} kredit`}
        </button>
        <p className="small">Hari ke-7 bonus terbesar. Lewat satu hari, streak mulai dari awal (zona waktu WIB).</p>
      </div>

      {/* promo */}
      <div className="card stack">
        <h2>Kode promo</h2>
        <div className="row" style={{ flexWrap: "nowrap" }}>
          <input value={promo} onChange={(e) => setPromo(e.target.value.toUpperCase())} placeholder="Masukkan kode" maxLength={32} />
          <button className="btn btn-primary" disabled={!promo.trim() || busy === "promo"} onClick={redeemPromo}>Tukar</button>
        </div>
      </div>

      {/* referral */}
      {ref && (
        <div className="card stack">
          <h2>Ajak teman</h2>
          <p>Kamu dan temanmu sama-sama dapat <b>+{ref.bonus} kredit</b>. Sudah mengajak {ref.count}/{ref.max} teman.</p>
          <div className="card row space" style={{ background: "var(--panel-2)" }}>
            <code style={{ fontSize: 20, letterSpacing: "0.15em" }}>{ref.code}</code>
            <button className="btn btn-sm btn-primary" onClick={share}>Bagikan</button>
          </div>
          {ref.canApply && (
            <>
              <div className="row" style={{ flexWrap: "nowrap" }}>
                <input value={refInput} onChange={(e) => setRefInput(e.target.value.toUpperCase())} placeholder="Punya kode dari teman?" maxLength={12} />
                <button className="btn" disabled={!refInput.trim() || busy === "ref"} onClick={applyRef}>Pakai</button>
              </div>
              <p className="small">Hanya bisa dipakai sekali, dalam {ref.windowDays} hari pertama akunmu.</p>
            </>
          )}
        </div>
      )}

      {/* penukaran */}
      <div className="stack">
        <h2 className="section-title">Tukar kartu dengan hadiah</h2>
        {reds && reds.length === 0 && (
          <div className="card"><p>Belum ada penukaran. Cek lagi nanti!</p></div>
        )}
        {(reds ?? []).map((r) => {
          const pct = r.progress.need > 0 ? Math.round((r.progress.have / r.progress.need) * 100) : 0;
          return (
            <div className="card stack" key={r.id}>
              <div className="row space" style={{ alignItems: "flex-start", flexWrap: "nowrap" }}>
                <div className="stack" style={{ gap: 6 }}>
                  <h3 style={{ margin: 0 }}>{r.title}</h3>
                  {r.description && <p>{r.description}</p>}
                  <p className="small" style={{ margin: 0 }}>
                    {r.type === "set"
                      ? `Lengkapi semua kartu paket ${r.packageName}`
                      : `Punya kartu "${r.entryTitle}" (paket ${r.packageName})`}
                    {r.rewardLabel ? ` → 🎁 ${r.rewardLabel}` : ""}
                  </p>
                </div>
                {r.type === "card" && r.entryTitle && r.entryRarity && (
                  <div style={{ width: 70, flex: "0 0 70px" }}>
                    <RarityCard title={r.entryTitle} rarity={r.entryRarity} />
                  </div>
                )}
              </div>

              {r.claimed ? (
                <div className="stack" style={{ gap: 8 }}>
                  <span className="badge badge-active" style={{ marginBottom: 0 }}>Sudah ditukar ✓</span>
                  <RewardView type={r.claimed.rewardType} payload={r.claimed.payload} instructions={r.claimed.instructions} />
                </div>
              ) : (
                <>
                  <div className="progress"><i style={{ width: `${pct}%` }} /></div>
                  <div className="row space">
                    <span className="small" style={{ margin: 0 }}>{r.progress.have}/{r.progress.need} terkumpul</span>
                    {r.progress.eligible ? (
                      <button className="btn btn-primary btn-glow" disabled={busy === `red-${r.id}`} onClick={() => redeem(r.id)}>
                        🎁 Tukar sekarang
                      </button>
                    ) : (
                      <Link href="/gacha" className="btn btn-sm">Cari kartunya</Link>
                    )}
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
