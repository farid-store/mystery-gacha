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
  moveValue: number | null;
  moveUnit: "pts" | "pips";
  netProfitUsd: number;
  returnPct: number | null;
  isWin: boolean;
}

interface TopPairItem {
  symbol: string;
  trades: number;
  volume: number;
  winRatePct: number;
  netProfitUsd: number;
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
  primaryPair: string;
  connectionStatus: "LIVE" | "STALE" | "OFFLINE";
  lastUpdatedMs: number | null;
  ageSec: number | null;
  eaEnabled: boolean;
  eaVersion: string;
  sessionNow: string;
  guardStatus: "SAFE" | "GUARD_ACTIVE" | "LOCKOUT" | "NEWS_BLACKOUT";
  openPositionsCount: number;
  balance: number;
  equity: number;
  startingBalance: number;
  netProfitUsd: number;
  floatingProfitUsd: number;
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
  topPairs: TopPairItem[];
  mtfSummary: MtfTrendItem[];
  recentTrades: RecentTradeItem[];
}

function fmtUsd(val: number | null, signed = false) {
  if (val === null || !Number.isFinite(val)) return "—";
  const abs = Math.abs(val).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (signed) {
    return `${val > 0 ? "+" : val < 0 ? "-" : ""}$${abs}`;
  }
  return `${val < 0 ? "-" : ""}$${abs}`;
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

const cardStyle: React.CSSProperties = {
  boxSizing: "border-box",
  width: "100%",
  maxWidth: "100%",
  minWidth: 0,
  overflow: "hidden",
  background: "linear-gradient(180deg, #16191D 0%, #101214 100%)",
  border: "1px solid rgba(197, 164, 109, 0.22)",
  borderRadius: 18,
  padding: "18px",
  boxShadow: "0 18px 40px rgba(0, 0, 0, 0.28)",
};

const boxStyle: React.CSSProperties = {
  boxSizing: "border-box",
  minWidth: 0,
  maxWidth: "100%",
  background: "#1C2024",
  border: "1px solid rgba(255,255,255,0.06)",
  borderRadius: 12,
  padding: "13px 14px",
  overflowWrap: "anywhere",
};

const miniStatStyle: React.CSSProperties = {
  boxSizing: "border-box",
  minWidth: 0,
  maxWidth: "100%",
  overflowWrap: "anywhere",
};

export function LiveAdminPortfolio() {
  const [data, setData] = useState<LivePortfolioSummary | null | undefined>(undefined);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 768px)");
    const syncMq = () => setIsMobile(mq.matches);
    syncMq();
    mq.addEventListener("change", syncMq);
    return () => mq.removeEventListener("change", syncMq);
  }, []);

  useEffect(() => {
    let active = true;

    async function pull() {
      if (document.hidden) return;
      try {
        const res = await fetch("/api/admin/live-portofolio", { cache: "no-store" });
        if (!res.ok) throw new Error("fetch failed");
        const json = (await res.json()) as { item: LivePortfolioSummary | null };
        if (active) setData(json.item);
      } catch {
        if (active) setData((prev) => prev ?? null);
      }
    }

    pull();
    const id = window.setInterval(pull, 60_000);
    const onVis = () => {
      if (!document.hidden) pull();
    };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      active = false;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  if (data === undefined) {
    return (
      <section className="gb-section" aria-label="Statistik portofolio live" style={{ minWidth: 0 }}>
        <div className="gb-section-head">
          <span className="gb-eyebrow">Transparansi Performa</span>
          <h2>Performa akun live terpantau otomatis</h2>
        </div>
        <div className="skeleton" style={{ height: 280, borderRadius: 18 }} />
      </section>
    );
  }

  if (!data) {
    return null;
  }

  const isProfit = data.netProfitUsd >= 0;
  const statusLabel =
    data.connectionStatus === "LIVE"
      ? "LIVE"
      : data.connectionStatus === "STALE"
        ? "TERBARU"
        : "STANDBY";

  const dailyRatio =
    data.dailyLossLimitPct > 0
      ? Math.min(100, (data.dailyLossPct / data.dailyLossLimitPct) * 100)
      : 0;
  const overallRatio =
    data.overallLossLimitPct > 0
      ? Math.min(100, (data.overallLossPct / data.overallLossLimitPct) * 100)
      : 0;

  const targetBlock = (
    <div style={boxStyle}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        <span style={{ fontSize: 11.5, color: "#A5A7A8" }}>Progres Target Profit</span>
        <span style={{ fontSize: 11.5, fontWeight: 700, color: "#C5A46D" }}>
          {data.targetProgressPct !== null ? `${data.targetProgressPct.toFixed(0)}% tercapai` : "—"}
        </span>
      </div>
      <strong
        style={{
          fontSize: 19,
          fontFamily: "var(--font-mono, monospace)",
          color: "#C5A46D",
          display: "block",
          marginTop: 4,
        }}
      >
        {fmtSignedPct(data.profitPct)}{" "}
        <span style={{ fontSize: 12.5, fontWeight: 500, color: "#A5A7A8" }}>
          / {data.profitTargetPct !== null ? `${data.profitTargetPct.toFixed(1)}%` : "—"}
        </span>
      </strong>
      <div
        style={{
          marginTop: 8,
          height: 6,
          borderRadius: 99,
          background: "rgba(255,255,255,0.08)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${data.targetProgressPct ?? 0}%`,
            height: "100%",
            background: "linear-gradient(90deg, #C5A46D, #E2C58D)",
            borderRadius: 99,
          }}
        />
      </div>
    </div>
  );

  return (
    <section
      className="gb-section"
      aria-label="Statistik portofolio live"
      style={{ minWidth: 0, maxWidth: "100%" }}
    >
      <div className="gb-section-head">
        <span className="gb-eyebrow">
          <Icon name="trending-up" size={14} /> Transparansi Portofolio
        </span>
        <h2>Performa akun live terpantau otomatis</h2>
        <p>
          Data sinkron langsung dari MetaTrader 5 secara real-time. Rincian lengkap tiap
          akun tersedia di Terminal.
        </p>
      </div>

      <div className="gb-porto-card" style={cardStyle}>
        {/* Top Bar: Identitas Akun & CTA */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            paddingBottom: 14,
            borderBottom: "1px solid rgba(255,255,255,0.07)",
            minWidth: 0,
          }}
        >
          <div style={{ display: "flex", alignItems: "flex-start", gap: 10, minWidth: 0, flex: "1 1 240px" }}>
            <span
              className={`gb-porto-dot${data.connectionStatus === "LIVE" ? " is-live" : ""}`}
              style={{ marginTop: 6, flexShrink: 0 }}
              aria-hidden="true"
            />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                <b style={{ fontSize: 16, color: "#F2EFE8", letterSpacing: "-0.01em" }}>
                  {data.label}
                </b>
                <span
                  style={{
                    fontSize: 10.5,
                    fontWeight: 700,
                    padding: "2px 8px",
                    borderRadius: 99,
                    background:
                      data.connectionStatus === "LIVE"
                        ? "rgba(45, 245, 163, 0.14)"
                        : "rgba(197, 164, 109, 0.16)",
                    color: data.connectionStatus === "LIVE" ? "#2DF5A3" : "#C5A46D",
                    border: "1px solid rgba(197, 164, 109, 0.25)",
                  }}
                >
                  {statusLabel} · {fmtAge(data.ageSec)}
                </span>
              </div>
              <div
                style={{
                  fontSize: 12,
                  color: "#A5A7A8",
                  marginTop: 4,
                  overflowWrap: "anywhere",
                }}
              >
                {data.broker} ({data.leverage}) · Fokus Utama{" "}
                <strong style={{ color: "#C5A46D" }}>{data.primaryPair}</strong>
                {data.sessionNow ? ` · Sesi ${data.sessionNow}` : ""}
              </div>
            </div>
          </div>

          <Link href="/terminal" className="btn btn-outline" style={{ flexShrink: 0 }}>
            Buka Terminal <Icon name="arrow-right" size={15} />
          </Link>
        </div>

        {/* Highlight Saldo & Net Profit USD: 3 kolom di desktop, 2 kolom simetris di mobile */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: isMobile ? "repeat(2, minmax(0, 1fr))" : "repeat(3, minmax(0, 1fr))",
            gap: 10,
            marginTop: 14,
            minWidth: 0,
          }}
        >
          <div style={boxStyle}>
            <span style={{ fontSize: 11.5, color: "#A5A7A8", display: "block" }}>
              Total Net Profit
            </span>
            <strong
              style={{
                fontSize: isMobile ? 17 : 20,
                fontFamily: "var(--font-mono, monospace)",
                color: isProfit ? "#2DF5A3" : "#FF5A73",
                display: "block",
                marginTop: 4,
              }}
            >
              {fmtUsd(data.netProfitUsd, true)}
            </strong>
            <small style={{ fontSize: 11.5, color: "#A5A7A8", display: "block", marginTop: 2 }}>
              {fmtSignedPct(data.profitPct)} dari modal {fmtUsd(data.startingBalance)}
            </small>
          </div>

          <div style={boxStyle}>
            <span style={{ fontSize: 11.5, color: "#A5A7A8", display: "block" }}>
              Balance / Equity
            </span>
            <strong
              style={{
                fontSize: isMobile ? 17 : 19,
                fontFamily: "var(--font-mono, monospace)",
                color: "#F2EFE8",
                display: "block",
                marginTop: 4,
              }}
            >
              {fmtUsd(data.equity)}
            </strong>
            <small style={{ fontSize: 11.5, color: "#A5A7A8", display: "block", marginTop: 2 }}>
              Balance {fmtUsd(data.balance)} · Floating {fmtUsd(data.floatingProfitUsd, true)}
            </small>
          </div>

          {!isMobile && targetBlock}
        </div>

        {isMobile && <div style={{ marginTop: 10 }}>{targetBlock}</div>}

        {/* Pair Paling Sering Di-trade */}
        {data.topPairs.length > 0 && (
          <div style={{ marginTop: 14, minWidth: 0 }}>
            <div style={{ fontSize: 11.5, color: "#A5A7A8", marginBottom: 8 }}>
              Distribusi Pair Paling Sering Di-trade
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, minWidth: 0 }}>
              {data.topPairs.map((pair, i) => (
                <div
                  key={pair.symbol}
                  style={{
                    boxSizing: "border-box",
                    display: "inline-flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    gap: 6,
                    maxWidth: "100%",
                    padding: "6px 11px",
                    borderRadius: 10,
                    background:
                      i === 0 ? "rgba(197, 164, 109, 0.14)" : "rgba(255, 255, 255, 0.04)",
                    border:
                      i === 0
                        ? "1px solid rgba(197, 164, 109, 0.4)"
                        : "1px solid rgba(255, 255, 255, 0.08)",
                    fontSize: 12,
                  }}
                >
                  <b style={{ color: i === 0 ? "#C5A46D" : "#F2EFE8" }}>{pair.symbol}</b>
                  <span style={{ color: "#A5A7A8" }}>
                    {pair.trades}x · {pair.volume.toFixed(2)} lot · WR {pair.winRatePct}%
                  </span>
                  <b style={{ color: pair.netProfitUsd >= 0 ? "#2DF5A3" : "#FF5A73" }}>
                    {fmtUsd(pair.netProfitUsd, true)}
                  </b>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Grid Statistik Performa & Risk (6 item = genap di 2 kolom mobile maupun 3 kolom desktop) */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: isMobile ? "repeat(2, minmax(0, 1fr))" : "repeat(3, minmax(0, 1fr))",
            gap: 10,
            marginTop: 14,
            minWidth: 0,
          }}
        >
          <div className="gb-porto-stat" style={miniStatStyle}>
            <span>Win Rate</span>
            <b>{data.winRatePct !== null ? `${data.winRatePct.toFixed(1)}%` : "—"}</b>
            <small>
              {data.winsCount}W / {data.lossesCount}L ({data.totalTrades} trade)
            </small>
          </div>

          <div className="gb-porto-stat" style={miniStatStyle}>
            <span>Profit Factor</span>
            <b>{fmtNum(data.profitFactor, 2)}</b>
            <small>Rata-rata tahan {fmtDuration(data.avgDurationSec)}</small>
          </div>

          <div className="gb-porto-stat" style={miniStatStyle}>
            <span>Aktivitas & Volume</span>
            <b>{data.totalVolume.toFixed(2)} Lot</b>
            <small>{data.tradingDays} hari trading aktif</small>
          </div>

          <div className="gb-porto-stat" style={miniStatStyle}>
            <span>Daily Loss</span>
            <b>
              {data.dailyLossPct.toFixed(2)}% / {data.dailyLossLimitPct || "—"}%
            </b>
            <small>Terpakai {dailyRatio.toFixed(0)}% limit harian</small>
          </div>

          <div className="gb-porto-stat" style={miniStatStyle}>
            <span>Overall Loss</span>
            <b>
              {data.overallLossPct.toFixed(2)}% / {data.overallLossLimitPct || "—"}%
            </b>
            <small>Terpakai {overallRatio.toFixed(0)}% limit total</small>
          </div>

          <div className="gb-porto-stat" style={miniStatStyle}>
            <span>Status EA & Posisi</span>
            <b>{data.openPositionsCount} Posisi</b>
            <small>
              EA {data.eaEnabled ? `ON ${data.eaVersion}` : "Paused"} ·{" "}
              {data.guardStatus === "SAFE" ? "Guard Aman" : data.guardStatus}
            </small>
          </div>
        </div>

        {/* Tabel 5 Eksekusi Terakhir */}
        {data.recentTrades.length > 0 && (
          <div style={{ marginTop: 16, minWidth: 0 }}>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 6,
                marginBottom: 8,
              }}
            >
              <span style={{ fontSize: 12.5, fontWeight: 600, color: "#F2EFE8" }}>
                Riwayat Eksekusi Terbaru
              </span>
              <span style={{ fontSize: 11.5, color: "#A5A7A8" }}>5 transaksi terakhir</span>
            </div>

            <div
              style={{
                boxSizing: "border-box",
                width: "100%",
                maxWidth: "100%",
                minWidth: 0,
                borderRadius: 12,
                border: "1px solid rgba(255,255,255,0.07)",
                overflowX: "auto",
                WebkitOverflowScrolling: "touch",
              }}
            >
              <table
                className="gb-matrix"
                style={{ fontSize: 12, width: "100%", minWidth: 560, borderCollapse: "collapse" }}
              >
                <thead>
                  <tr>
                    <th style={{ textAlign: "left", padding: "9px 10px" }}>Waktu Close</th>
                    <th style={{ textAlign: "left", padding: "9px 10px" }}>Pair</th>
                    <th style={{ textAlign: "left", padding: "9px 10px" }}>Arah</th>
                    <th style={{ textAlign: "right", padding: "9px 10px" }}>Lot</th>
                    <th style={{ textAlign: "right", padding: "9px 10px" }}>Durasi</th>
                    <th style={{ textAlign: "right", padding: "9px 10px" }}>Pergerakan</th>
                    <th style={{ textAlign: "right", padding: "9px 10px" }}>P/L ($)</th>
                    <th style={{ textAlign: "right", padding: "9px 10px" }}>Return</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentTrades.map((t, idx) => (
                    <tr key={`${t.closeTimeSec}-${idx}`}>
                      <td style={{ padding: "9px 10px", whiteSpace: "nowrap" }}>
                        {fmtTradeDate(t.closeTimeSec)}
                      </td>
                      <td style={{ padding: "9px 10px", fontWeight: 700, color: "#F2EFE8", whiteSpace: "nowrap" }}>
                        {t.symbol}
                      </td>
                      <td style={{ padding: "9px 10px", whiteSpace: "nowrap" }}>
                        <span
                          style={{
                            display: "inline-block",
                            padding: "2px 7px",
                            borderRadius: 6,
                            fontSize: 10.5,
                            fontWeight: 700,
                            background:
                              t.side === "BUY"
                                ? "rgba(45, 245, 163, 0.14)"
                                : "rgba(255, 90, 115, 0.14)",
                            color: t.side === "BUY" ? "#2DF5A3" : "#FF5A73",
                          }}
                        >
                          {t.side}
                        </span>
                      </td>
                      <td style={{ padding: "9px 10px", textAlign: "right", whiteSpace: "nowrap" }}>
                        {t.volume.toFixed(2)}
                      </td>
                      <td style={{ padding: "9px 10px", textAlign: "right", whiteSpace: "nowrap" }}>
                        {fmtDuration(t.durationSec)}
                      </td>
                      <td
                        style={{
                          padding: "9px 10px",
                          textAlign: "right",
                          whiteSpace: "nowrap",
                          color: t.isWin ? "#2DF5A3" : "#FF5A73",
                        }}
                      >
                        {t.moveValue !== null
                          ? `${t.moveValue > 0 ? "+" : ""}${t.moveValue.toFixed(1)} ${t.moveUnit}`
                          : "—"}
                      </td>
                      <td
                        style={{
                          padding: "9px 10px",
                          textAlign: "right",
                          fontWeight: 700,
                          whiteSpace: "nowrap",
                          color: t.isWin ? "#2DF5A3" : "#FF5A73",
                        }}
                      >
                        {fmtUsd(t.netProfitUsd, true)}
                      </td>
                      <td
                        style={{
                          padding: "9px 10px",
                          textAlign: "right",
                          whiteSpace: "nowrap",
                          color: t.isWin ? "#2DF5A3" : "#FF5A73",
                        }}
                      >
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
