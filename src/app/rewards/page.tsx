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
    <div className="stack bonus-page">
      <style jsx global>{`.bonus-page{width:100%;min-width:0;gap:20px}.bonus-page>*{min-width:0}
.bonus-page .bonus-redeem-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;align-items:stretch}
.bonus-page .bonus-redemption-card{min-width:0;height:100%;align-content:start;padding:16px;gap:13px}
.bonus-page .bonus-redemption-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;min-width:0}
.bonus-page .bonus-redemption-copy{flex:1 1 130px;min-width:0;gap:6px}
.bonus-page .bonus-redemption-copy h3,.bonus-page .bonus-redemption-copy p{overflow-wrap:anywhere}
.bonus-page .bonus-redemption-art{width:64px;flex:0 0 64px;min-width:0}
.bonus-page .bonus-redemption-actions{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.bonus-page .bonus-redemption-actions .btn{max-width:100%;white-space:normal;text-align:center}
.bonus-page .bonus-redemption-card .progress{width:100%}
.bonus-page .bonus-checkin-grid{grid-template-columns:repeat(7,minmax(0,1fr))}
.bonus-page .bonus-inline-form{display:flex;gap:9px;min-width:0}
.bonus-page .bonus-inline-form input{min-width:0;flex:1 1 auto}
.bonus-page .bonus-inline-form .btn{flex:0 0 auto}
.bonus-page .bonus-ref-code{min-width:0;flex-wrap:wrap;overflow-wrap:anywhere}
@media(max-width:980px){.bonus-page .bonus-redeem-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}}
@media(max-width:560px){.bonus-page{gap:15px}.bonus-page .card{padding:14px;border-radius:14px}.bonus-page .bonus-redeem-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.bonus-page .bonus-redemption-card{padding:12px;gap:10px}.bonus-page .bonus-redemption-head{flex-direction:column-reverse;gap:9px}.bonus-page .bonus-redemption-art{width:56px;flex-basis:56px;align-self:flex-start}.bonus-page .bonus-redemption-actions{align-items:stretch;flex-direction:column;gap:8px}.bonus-page .bonus-redemption-actions>*{width:100%;text-align:center;justify-content:center}.bonus-page .bonus-redemption-actions .small{text-align:left}.bonus-page .bonus-inline-form{align-items:stretch}.bonus-page .bonus-inline-form .btn{padding-inline:12px}.bonus-page .btn-lg{width:100%;padding:13px 14px;font-size:14px}.bonus-page .bonus-checkin-grid{gap:5px!important}.bonus-page .bonus-checkin-grid>div{padding:8px 1px!important;font-size:11px!important}.bonus-page .bonus-checkin-grid .small{font-size:10px}}
@media(max-width:380px){.bonus-page .bonus-redeem-grid{grid-template-columns:minmax(0,1fr)}.bonus-page .bonus-redemption-head{flex-direction:row}.bonus-page .bonus-redemption-art{width:60px;flex-basis:60px}.bonus-page .bonus-redemption-actions{flex-direction:row;align-items:center}.bonus-page .bonus-redemption-actions>*{width:auto}}`}</style>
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
        <div className="grid bonus-checkin-grid" style={{ gridTemplateColumns: "repeat(7, 1fr)", gap: 6 }}>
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
        <div className="row bonus-inline-form" style={{ flexWrap: "nowrap" }}>
          <input value={promo} onChange={(e) => setPromo(e.target.value.toUpperCase())} placeholder="Masukkan kode" maxLength={32} />
          <button className="btn btn-primary" disabled={!promo.trim() || busy === "promo"} onClick={redeemPromo}>Tukar</button>
        </div>
      </div>

      {/* referral */}
      {ref && (
        <div className="card stack">
          <h2>Ajak teman</h2>
          <p>Kamu dan temanmu sama-sama dapat <b>+{ref.bonus} kredit</b>. Sudah mengajak {ref.count}/{ref.max} teman.</p>
          <div className="card row space bonus-ref-code" style={{ background: "var(--panel-2)" }}>
            <code style={{ fontSize: 20, letterSpacing: "0.15em" }}>{ref.code}</code>
            <button className="btn btn-sm btn-primary" onClick={share}>Bagikan</button>
          </div>
          {ref.canApply && (
            <>
              <div className="row bonus-inline-form" style={{ flexWrap: "nowrap" }}>
                <input value={refInput} onChange={(e) => setRefInput(e.target.value.toUpperCase())} placeholder="Punya kode dari teman?" maxLength={12} />
                <button className="btn" disabled={!refInput.trim() || busy === "ref"} onClick={applyRef}>Pakai</button>
              </div>
              <p className="small">Hanya bisa dipakai sekali, dalam {ref.windowDays} hari pertama akunmu.</p>
            </>
          )}
        </div>
      )}

      {/* penukaran */}
      <div className="stack bonus-redemptions">
        <h2 className="section-title">Tukar kartu dengan hadiah</h2>
        {reds && reds.length === 0 && (
          <div className="card"><p>Belum ada penukaran. Cek lagi nanti!</p></div>
        )}
        <div className="bonus-redeem-grid">
        {(reds ?? []).map((r) => {
          const pct = r.progress.need > 0 ? Math.round((r.progress.have / r.progress.need) * 100) : 0;
          return (
            <div className="card stack bonus-redemption-card" key={r.id}>
              <div className="bonus-redemption-head">
                <div className="stack bonus-redemption-copy" style={{ gap: 6 }}>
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
                  <div className="bonus-redemption-art">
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
                  <div className="bonus-redemption-actions">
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
    </div>
  );
}
