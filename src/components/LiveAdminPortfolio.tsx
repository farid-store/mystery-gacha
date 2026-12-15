"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/Icon";

interface RecentTradeItem {
  symbol: string;
  side: "BUY" | "SELL";
  volume: number;
  closeTimeSec: number;
  durationSec: number;
  pips: number | null;
  returnPct: number | null;
  isWin: boolean;
}

interface MtfTrendItem {
  tf: string;
  dir: number;
  valid: boolean;
}

export interface LivePortfolioSummary {
  accountId: string;
  label: string;
  broker: string;
  leverage: string;
  currency: string;
  symbolFocus: string;
  connectionStatus: "LIVE" | "STALE" | "OFFLINE";
  lastUpdatedMs: number | null;
  ageSec: number | null;
  eaEnabled: boolean;
  syncEnabled: boolean;
  eaVersion: string;
  sessionNow: string;
  guardStatus: "SAFE" | "GUARD_ACTIVE" | "LOCKOUT" | "NEWS_BLACKOUT";
  openPositionsCount: number;
  floatingPct: number | null;
  profitPct: number | null;
  profitTargetPct: number | null;
  targetProgressPct: number | null;
  winRatePct: number | null;
  profitFactor: number | null;
  winsCount: number;
  lossesCount: number;
  totalTrades: number;
  totalVolume: number;
  avgDurationSec: number;
  tradingDays: number;
  dailyLossPct: number;
  dailyLossLimitPct: number;
  overallLossPct: number;
  overallLossLimitPct: number;
  mtfSummary: MtfTrendItem[];
  recentTrades: RecentTradeItem[];
}

function fmtSignedPct(val: number | null) {
  if (val === null || !Number.isFinite(val)) return "—";
  const sign = val > 0 ? "+" : "";
  return `${sign}${val.toFixed(2)}%`;
}

function fmtNum(val: number | null, digits = 2) {
  if (val === null || !Number.isFinite(val)) return "—";
  return val.toFixed(digits);
}

function fmtAge(ageSec: number | null) {
  if (ageSec === null) return "Menunggu snapshot";
  if (ageSec < 60) return `${ageSec}d lalu`;
  const mins = Math.floor(ageSec / 60);
  if (mins < 60) return `${mins}m lalu`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}j ${mins % 60}m lalu`;
}

function fmtDuration(sec: number) {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s}d`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return `${h}j ${m % 60}m`;
}

function fmtTradeDate(sec: number) {
  if (!sec) return "—";
  return new Date(sec * 1000).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function LiveAdminPortfolio() {
  const [data, setData] = useState<LivePortfolioSummary | null | undefined>(undefined);

  useEffect(() => {
    let active = true;

    async function pull() {
      try {
        const res = await fetch("/api/admin/live-portofolio", { cache: "no-store" });
        if (!res.ok) throw new Error("fetch failed");
        const json = (await res.json()) as { item: LivePortfolioSummary | null };
        if (active) setData(json.item);
      } catch {
        if (active) setData(null);
      }
    }

    pull();
    const id = window.setInterval(pull, 20_000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, []);

  if (data === undefined) {
    return (
      <section className="gb-section" aria-label="Statistik portofolio live">
        <div className="gb-section-head">
          <span className="gb-eyebrow">Transparansi Performa</span>
          <h2>Performa akun live terpantau otomatis</h2>
        </div>
        <div className="skeleton" style={{ height: 240, borderRadius: 16 }} />
      </section>
    );
  }

  if (!data) {
    return (
      <section className="gb-section" aria-label="Statistik portofolio live">
        <div className="gb-section-head">
          <span className="gb-eyebrow">
            <Icon name="trending-up" size={14} /> Transparansi Portofolio
          </span>
          <h2>Performa akun live terpantau otomatis</h2>
          <p>Menunggu snapshot akun live dari EA MT5.</p>
        </div>
      </section>
    );
  }

  const isPositive = (data.profitPct ?? 0) >= 0;
  const statusLabel =
    data.connectionStatus === "LIVE"
      ? "LIVE · Otomatis Terpilih"
      : data.connectionStatus === "STALE"
        ? "Snapshot Terbaru"
        : "Standby / Offline";

  const guardBadge =
    data.guardStatus === "LOCKOUT"
      ? "Lockout Aktif"
      : data.guardStatus === "NEWS_BLACKOUT"
        ? "News Blackout"
        : data.guardStatus === "GUARD_ACTIVE"
          ? "Loss Guard Aktif"
          : "Risk Guard Aman";

  const dailyRatio =
    data.dailyLossLimitPct > 0
      ? Math.min(100, (data.dailyLossPct / data.dailyLossLimitPct) * 100)
      : 0;
  const overallRatio =
    data.overallLossLimitPct > 0
      ? Math.min(100, (data.overallLossPct / data.overallLossLimitPct) * 100)
      : 0;

  return (
    <section className="gb-section" aria-label="Statistik portofolio live">
      <div className="gb-section-head">
        <span className="gb-eyebrow">
          <Icon name="trending-up" size={14} /> Transparansi Portofolio
        </span>
        <h2>Performa akun live terpantau otomatis</h2>
        <p>
          Rekap performa real-time langsung dari catatan EA MT5 tanpa mengekspos nominal
          saldo pribadi. Detail penuh multi-akun tersedia di Terminal.
        </p>
      </div>

      <div className="gb-porto-card">
        {/* Header Identitas & Status */}
        <div className="gb-porto-head">
          <div className="gb-porto-identity">
            <span
              className={`gb-porto-dot${data.connectionStatus === "LIVE" ? " is-live" : ""}`}
              aria-hidden="true"
            />
            <div>
              <b>{data.label}</b>
              <span className="gb-muted">
                {" "}
                · {data.broker} ({data.leverage}) · Fokus {data.symbolFocus} · {statusLabel} (
                {fmtAge(data.ageSec)})
              </span>
            </div>
          </div>

          <Link href="/terminal" className="btn btn-outline">
            Buka Terminal <Icon name="arrow-right" size={15} />
          </Link>
        </div>

        {/* Badge Kondisi Sistem & Sesi */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 8,
            marginBottom: 14,
            fontSize: 12,
          }}
        >
          <span className="gb-pill">
            EA {data.eaEnabled ? "ON" : "Paused"} {data.eaVersion}
          </span>
          <span className="gb-pill">{guardBadge}</span>
          {data.sessionNow && <span className="gb-pill">Sesi {data.sessionNow}</span>}
          {data.tradingDays > 0 && (
            <span className="gb-pill">{data.tradingDays} Hari Trading</span>
          )}
          {data.totalVolume > 0 && (
            <span className="gb-pill">Total {data.totalVolume.toFixed(2)} Lot</span>
          )}
          {data.mtfSummary
            .filter((m) => m.valid)
            .slice(0, 4)
            .map((m) => (
              <span key={m.tf} className="gb-pill">
                {m.tf}: {m.dir > 0 ? "UP ▲" : m.dir < 0 ? "DOWN ▼" : "NETRAL"}
              </span>
            ))}
        </div>

        {/* Grid Metrik Utama (8 Kartu Rinci) */}
        <div className="gb-porto-stats">
          <div className="gb-porto-stat">
            <span>Return vs Modal</span>
            <b className={isPositive ? "gb-yes" : "gb-neg"}>{fmtSignedPct(data.profitPct)}</b>
            <small>
              {data.profitTargetPct !== null
                ? `Target ${data.profitTargetPct.toFixed(1)}% (${
                    data.targetProgressPct !== null ? `${data.targetProgressPct.toFixed(0)}%` : "—"
                  })`
                : "Pantauan real-time"}
            </small>
            {data.targetProgressPct !== null && (
              <div
                style={{
                  marginTop: 6,
                  height: 5,
                  borderRadius: 99,
                  background: "rgba(255,255,255,0.08)",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: `${data.targetProgressPct}%`,
                    height: "100%",
                    background: "var(--gold, #c5a46d)",
                  }}
                />
              </div>
            )}
          </div>

          <div className="gb-porto-stat">
            <span>Win Rate</span>
            <b>{data.winRatePct !== null ? `${data.winRatePct.toFixed(1)}%` : "—"}</b>
            <small>
              {data.winsCount}W / {data.lossesCount}L ({data.totalTrades} trade)
            </small>
          </div>

          <div className="gb-porto-stat">
            <span>Profit Factor</span>
            <b>{fmtNum(data.profitFactor, 2)}</b>
            <small>Rata-rata tahan {fmtDuration(data.avgDurationSec)}</small>
          </div>

          <div className="gb-porto-stat">
            <span>Daily Loss</span>
            <b>
              {data.dailyLossPct.toFixed(2)}% / {data.dailyLossLimitPct || "—"}%
            </b>
            <small>Terpakai {dailyRatio.toFixed(0)}% dari batas harian</small>
          </div>

          <div className="gb-porto-stat">
            <span>Overall Loss</span>
            <b>
              {data.overallLossPct.toFixed(2)}% / {data.overallLossLimitPct || "—"}%
            </b>
            <small>Terpakai {overallRatio.toFixed(0)}% dari batas total</small>
          </div>

          <div className="gb-porto-stat">
            <span>Posisi Berjalan</span>
            <b>{data.openPositionsCount}</b>
            <small>
              Floating{" "}
              {data.floatingPct !== null ? fmtSignedPct(data.floatingPct) : "0.00%"}
            </small>
          </div>
        </div>

        {/* Ringkasan 5 Trade Tertutup Terakhir (Tanpa Nominal USD) */}
        {data.recentTrades.length > 0 && (
          <div style={{ marginTop: 16 }}>
            <div
              style={{
                fontSize: 12,
                fontWeight: 600,
                opacity: 0.8,
                marginBottom: 8,
              }}
            >
              Riwayat Eksekusi Terbaru
            </div>
            <div className="gb-table-wrap">
              <table className="gb-matrix" style={{ fontSize: 12.5 }}>
                <thead>
                  <tr>
                    <th>Waktu Close</th>
                    <th>Pair</th>
                    <th>Arah</th>
                    <th>Lot</th>
                    <th>Durasi</th>
                    <th>Hasil (Pips)</th>
                    <th>Return</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentTrades.map((t, idx) => (
                    <tr key={`${t.closeTimeSec}-${idx}`}>
                      <td>{fmtTradeDate(t.closeTimeSec)}</td>
                      <td>
                        <b>{t.symbol}</b>
                      </td>
                      <td className={t.side === "BUY" ? "gb-yes" : "gb-neg"}>{t.side}</td>
                      <td>{t.volume.toFixed(2)}</td>
                      <td>{fmtDuration(t.durationSec)}</td>
                      <td className={t.isWin ? "gb-yes" : "gb-neg"}>
                        {t.pips !== null
                          ? `${t.pips > 0 ? "+" : ""}${t.pips.toFixed(1)}p`
                          : "—"}
                      </td>
                      <td className={t.isWin ? "gb-yes" : "gb-neg"}>
                        {t.returnPct !== null ? fmtSignedPct(t.returnPct) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
