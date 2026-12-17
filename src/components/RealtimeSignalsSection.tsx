"use client";

import { useCallback, useEffect, useId, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";
import { requestVipFcmToken } from "@/lib/firebase/client";
import { Icon, LevelBadge } from "@/components/Icon";
import { LEVEL_RANK } from "@/lib/brand";

type OhlcTuple = [number, number, number, number, number, number];
type ConnectionStatus = "LIVE" | "STALE" | "OFFLINE";

interface SignalItem {
  id: string;
  ticket: string;
  layerIndex: number;
  symbol: string;
  dir: "BUY" | "SELL";
  orderType: string;
  tf: string;
  entry: number;
  currentPrice: number | null;
  sl: number;
  tp: number;
  slDistance: number | null;
  tpDistance: number | null;
  distanceUnit: "pts" | "pips";
  rr: string | null;
  riskPct: number | null;
  profitUsd: number | null;
  floatingPct: number | null;
  volume: number;
  timeSec: number;
  holdingSec: number;
  isOpenPosition: boolean;
  missingSlTp: boolean;
}

interface AlertFeedEntry {
  id: string;
  type: string;
  title: string;
  body: string;
  symbol: string;
  at: string;
}

interface DailyTradeDetail {
  ticket: string;
  dir: "BUY" | "SELL";
  orderType: string;
  entry: number;
  close: number;
  sl: number;
  tp: number;
  initialSl: number;
  initialTp: number;
  volume: number;
  openTimeSec: number;
  closeTimeSec: number;
  durationSec: number;
  profit: number;
  swap: number;
  commission: number;
  netProfit: number;
  initialRiskMoney: number;
  rMultiple: number | null;
  rNet: number | null;
  exitReason: string;
}
interface TradeReplayBar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  symbol: string;
  tf: string;
}
interface TradeDetailApiResponse {
  trade: DailyTradeDetail | null;
  bars: TradeReplayBar[];
}
interface DailyActivityEntry {
  id: string;
  source: "Posisi" | "Order" | "History";
  title: string;
  body: string;
  symbol: string;
  at: string;
  trade?: DailyTradeDetail;
}

interface RealtimeSignalsApiResponse {
  accountLabel: string;
  sessionNow: string;
  connectionStatus?: ConnectionStatus;
  updatedAt?: number | null;
  pushEnabled: boolean;
  bars: Record<string, OhlcTuple[]>;
  running: SignalItem[];
  pending: SignalItem[];
  recentAlerts?: AlertFeedEntry[];
  dailyHistory?: DailyActivityEntry[];
}

const TF_OPTIONS = ["M1", "M3", "M5", "M15", "M30", "H1", "H4"] as const;

function formatPrice(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return "—";
  const decimals = val >= 1000 ? 2 : val >= 10 ? 3 : 5;
  return val.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function formatHoldingDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return "Baru saja";
  const mins = Math.floor(sec / 60);
  if (mins < 1) return `${sec}d`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hours < 1) return `${mins}m`;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  if (days >= 1) {
    return remHours > 0 ? `${days}h ${remHours}j` : `${days}h`;
  }
  return remMins > 0 ? `${hours}j ${remMins}m` : `${hours}j`;
}

function formatWibTime(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  return new Date(ms).toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }) + " WIB";
}

function formatUpdatedAt(ms: number | null): string {
  if (!ms || !Number.isFinite(ms)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 5) return "Baru saja";
  if (diffSec < 60) return `${diffSec}d lalu`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m lalu`;
  return new Date(ms).toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getConnectionBadgeStyle(status: ConnectionStatus): {
  bg: string;
  border: string;
  color: string;
  dot: string;
} {
  if (status === "LIVE") {
    return {
      bg: "rgba(45, 245, 163, 0.14)",
      border: "rgba(45, 245, 163, 0.35)",
      color: "#2DF5A3",
      dot: "#2DF5A3",
    };
  }
  if (status === "STALE") {
    return {
      bg: "rgba(197, 164, 109, 0.16)",
      border: "rgba(197, 164, 109, 0.4)",
      color: "#C5A46D",
      dot: "#C5A46D",
    };
  }
  return {
    bg: "rgba(255, 90, 115, 0.14)",
    border: "rgba(255, 90, 115, 0.35)",
    color: "#FF5A73",
    dot: "#FF5A73",
  };
}

function buildSignalShareText(item: SignalItem): string {
  const slText =
    item.sl > 0
      ? `${formatPrice(item.sl)}${item.slDistance ? ` (${item.slDistance} ${item.distanceUnit})` : ""}`
      : "Belum dipasang";
  const tpText =
    item.tp > 0
      ? `${formatPrice(item.tp)}${item.tpDistance ? ` (${item.tpDistance} ${item.distanceUnit})` : ""}`
      : "Belum dipasang";

  return [
    `*GOLDEN BREAK CAPITAL*`,
    `*${item.symbol} — ${item.orderType}*`,
    ``,
    `Entry : ${formatPrice(item.entry)}`,
    `SL : ${slText}`,
    `TP : ${tpText}`,
    item.rr ? `R:R : ${item.rr}` : null,
    item.riskPct !== null ? `Risk : ${item.riskPct.toFixed(2)}%` : null,
    ``,
    `Tetap jaga risk masing-masing.`,
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}

async function copyTextWithFallback(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Lanjut ke fallback execCommand untuk iOS/Safari atau webview
    }
  }
  if (typeof document !== "undefined") {
    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  }
  return false;
}

async function shareTextOrWhatsapp(title: string, text: string): Promise<void> {
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ title, text });
      return;
    } catch {
      // Fallback ke WhatsApp
    }
  }
  const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(waUrl, "_blank", "noopener,noreferrer");
}

function SignalOhlcMiniChart({
  barsMap,
  defaultTf,
  entry,
  sl,
  tp,
  openTimeSec,
  dir,
}: {
  barsMap: Record<string, OhlcTuple[]>;
  defaultTf: string;
  entry: number;
  sl: number;
  tp: number;
  openTimeSec: number;
  dir: "BUY" | "SELL";
}) {
  const initialTf =
    TF_OPTIONS.find((t) => t === "M1" && (barsMap["M1"]?.length ?? 0) > 0) ??
    TF_OPTIONS.find((t) => t === defaultTf && (barsMap[t]?.length ?? 0) > 0) ??
    TF_OPTIONS.find((t) => (barsMap[t]?.length ?? 0) > 0) ??
    "M1";

  const [tf, setTf] = useState<string>(initialTf);
  const candles = (barsMap[tf] ?? []).slice(-36);

  if (candles.length === 0) {
    return (
      <div
        style={{
          marginTop: 10,
          padding: "12px",
          borderRadius: 10,
          background: "#101214",
          border: "1px solid rgba(255,255,255,0.06)",
          fontSize: 11.5,
          color: "#A5A7A8",
        }}
      >
        Data candle OHLC {tf} belum tersedia pada snapshot terbaru.
      </div>
    );
  }

  const levels = [entry, sl, tp].filter((v) => Number.isFinite(v) && v > 0);
  let minP = Math.min(...candles.map((c) => c[3]), ...levels);
  let maxP = Math.max(...candles.map((c) => c[2]), ...levels);
  if (maxP <= minP) maxP = minP + 1;
  const pad = (maxP - minP) * 0.08;
  minP -= pad;
  maxP += pad;

  const W = 440;
  const H = 190;
  const plotLeft = 10;
  const plotRight = 358;
  const plotTop = 14;
  const plotBottom = 172;
  const plotW = plotRight - plotLeft;
  const plotH = plotBottom - plotTop;

  const toY = (price: number) =>
    plotTop + ((maxP - price) / (maxP - minP)) * plotH;

  const step = plotW / Math.max(candles.length, 1);
  const bodyW = Math.max(3, Math.min(8, step * 0.62));

  let entryIdx = -1;
  if (openTimeSec > 0) {
    let bestDiff = Infinity;
    candles.forEach((c, idx) => {
      const diff = Math.abs(c[0] - openTimeSec);
      if (diff < bestDiff) {
        bestDiff = diff;
        entryIdx = idx;
      }
    });
  }

  const lines: { label: string; val: number; color: string; dash?: string }[] = [];
  if (entry > 0) lines.push({ label: "ENTRY", val: entry, color: "#C5A46D" });
  if (sl > 0) lines.push({ label: "SL", val: sl, color: "#FF5A73", dash: "4 3" });
  if (tp > 0) lines.push({ label: "TP", val: tp, color: "#2DF5A3", dash: "4 3" });

  return (
    <div
      style={{
        marginTop: 10,
        borderRadius: 10,
        background: "#101214",
        border: "1px solid rgba(197, 164, 109, 0.22)",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "6px 10px",
          borderBottom: "1px solid rgba(255,255,255,0.06)",
          background: "#16191D",
          gap: 6,
          flexWrap: "wrap",
        }}
      >
        <span style={{ fontSize: 11, color: "#A5A7A8" }}>
          Live Replay OHLC · <b style={{ color: "#F2EFE8" }}>{tf}</b>
        </span>
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
          {TF_OPTIONS.map((opt) => {
            const hasData = (barsMap[opt]?.length ?? 0) > 0;
            const active = tf === opt;
            return (
              <button
                key={opt}
                type="button"
                disabled={!hasData}
                onClick={() => setTf(opt)}
                style={{
                  padding: "2px 7px",
                  borderRadius: 5,
                  fontSize: 10.5,
                  fontWeight: 600,
                  cursor: hasData ? "pointer" : "not-allowed",
                  border: active
                    ? "1px solid #C5A46D"
                    : "1px solid rgba(255,255,255,0.08)",
                  background: active ? "rgba(197, 164, 109, 0.18)" : "transparent",
                  color: active ? "#C5A46D" : hasData ? "#F2EFE8" : "#555A60",
                }}
              >
                {opt}
              </button>
            );
          })}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        style={{ display: "block", width: "100%", height: "auto" }}
      >
        {[0.25, 0.5, 0.75].map((r) => {
          const gy = plotTop + plotH * r;
          return (
            <line
              key={r}
              x1={plotLeft}
              y1={gy}
              x2={plotRight}
              y2={gy}
              stroke="rgba(255,255,255,0.05)"
              strokeWidth="1"
            />
          );
        })}

        {lines.map((ln) => {
          const y = toY(ln.val);
          return (
            <g key={ln.label}>
              <line
                x1={plotLeft}
                y1={y}
                x2={plotRight}
                y2={y}
                stroke={ln.color}
                strokeWidth="1"
                strokeDasharray={ln.dash}
              />
              <rect
                x={plotRight + 2}
                y={y - 8}
                width="78"
                height="16"
                rx="3"
                fill="#1C2024"
                stroke={ln.color}
                strokeWidth="0.7"
              />
              <text
                x={plotRight + 41}
                y={y + 3}
                textAnchor="middle"
                fill={ln.color}
                fontSize="7.5"
                fontFamily="monospace"
                fontWeight="700"
              >
                {ln.label} {formatPrice(ln.val)}
              </text>
            </g>
          );
        })}

        {candles.map((c, idx) => {
          const [, o, h, l, cl] = c;
          const bull = cl >= o;
          const color = bull ? "#2DF5A3" : "#FF5A73";
          const cx = plotLeft + idx * step + step / 2;
          const yH = toY(h);
          const yL = toY(l);
          const yTop = toY(Math.max(o, cl));
          const yBot = toY(Math.min(o, cl));
          const bH = Math.max(2, yBot - yTop);

          return (
            <g key={`${c[0]}-${idx}`}>
              <line x1={cx} y1={yH} x2={cx} y2={yL} stroke={color} strokeWidth="1.2" />
              <rect
                x={cx - bodyW / 2}
                y={yTop}
                width={bodyW}
                height={bH}
                fill={color}
                rx="0.8"
              />
              {idx === entryIdx && entry > 0 && (
                <circle
                  cx={cx}
                  cy={toY(entry)}
                  r="4"
                  fill={dir === "BUY" ? "#2DF5A3" : "#FF5A73"}
                  stroke="#101214"
                  strokeWidth="1.2"
                />
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function formatTradeTime(sec: number): string {
  if (!sec) return "—";
  return new Date(sec * 1000).toLocaleString("id-ID", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta",
  }) + " WIB";
}

function TradeReplayChart({ bars, trade }: { bars: TradeReplayBar[]; trade: DailyTradeDetail }) {
  const availableTfs = ["M1", "M3", "M5", "M15", "M30", "H1", "H4", "D1", "W1"]
    .filter((tf) => bars.some((bar) => bar.tf === tf));
  const [tf, setTf] = useState(availableTfs.includes("M5") ? "M5" : (availableTfs[0] || ""));
  const candles = bars.filter((bar) => bar.tf === tf).slice(-180);
  const levels = [
    { label: "ENTRY", value: trade.entry, color: "#C5A46D" },
    { label: "SL", value: trade.sl || trade.initialSl, color: "#FF5A73" },
    { label: "TP", value: trade.tp || trade.initialTp, color: "#2DF5A3" },
    { label: "EXIT", value: trade.close, color: "#8CB4FF" },
  ].filter((item) => item.value > 0);
  if (candles.length < 3) {
    return (
      <div style={{ padding: 14, borderRadius: 10, background: "#101214", color: "#A5A7A8", fontSize: 12 }}>
        {candles.length ? "Candle OHLC yang tersimpan terlalu sedikit untuk membentuk replay yang layak." : "Candle OHLC untuk trade ini belum tersimpan. Sistem webhook saat ini menyimpan marketBars hanya untuk trade aktif dan trade yang baru ditutup (jendela default 60 menit). Riwayat transaksi tetap tersedia, tetapi chart historis lama tidak bisa dibuat ulang dari data yang tidak tersimpan."}
      </div>
    );
  }
  const baseMin = Math.min(...candles.map((bar) => bar.low), trade.entry || Infinity, trade.close || Infinity);
  const baseMax = Math.max(...candles.map((bar) => bar.high), trade.entry || -Infinity, trade.close || -Infinity);
  const baseRange = Math.max(baseMax - baseMin, 1e-9);
  const visibleLevels = levels.filter((level) =>
    level.label === "ENTRY" || level.label === "EXIT" ||
    (level.value >= baseMin - baseRange * 0.9 && level.value <= baseMax + baseRange * 0.9)
  );
  let minPrice = Math.min(baseMin, ...visibleLevels.map((level) => level.value));
  let maxPrice = Math.max(baseMax, ...visibleLevels.map((level) => level.value));
  if (!(maxPrice > minPrice)) maxPrice = minPrice + 1;
  const pad = (maxPrice - minPrice) * 0.08;
  minPrice -= pad; maxPrice += pad;
  const W = 820, H = 820, left = 12, right = 650, top = 38, bottom = 748;
  const y = (price: number) => bottom - ((price - minPrice) / (maxPrice - minPrice)) * (bottom - top);
  const step = (right - left) / candles.length;
  const bodyW = Math.max(2, Math.min(9, step * 0.62));
  const tfSeconds: Record<string, number> = { M1:60, M3:180, M5:300, M15:900, M30:1800, H1:3600, H4:14400, D1:86400, W1:604800 };
  const first = candles[0]?.time ?? 0;
  const last = (candles[candles.length - 1]?.time ?? 0) + (tfSeconds[tf] || 300);
  const coverage = first <= trade.openTimeSec + (tfSeconds[tf] || 300) && last >= trade.closeTimeSec - (tfSeconds[tf] || 300);
  const openIdx = candles.reduce((best, bar, index) => Math.abs(bar.time - trade.openTimeSec) < Math.abs(candles[best].time - trade.openTimeSec) ? index : best, 0);
  const closeIdx = candles.reduce((best, bar, index) => Math.abs(bar.time - trade.closeTimeSec) < Math.abs(candles[best].time - trade.closeTimeSec) ? index : best, 0);
  return (
    <div style={{ borderRadius: 10, overflow: "hidden", border: "1px solid rgba(197,164,109,.22)", background: "#101214" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 7, padding: "8px 10px", background: "#16191D", borderBottom: "1px solid rgba(255,255,255,.06)", whiteSpace: "nowrap" }}>
        <span style={{ color: "#F2EFE8", fontSize: 11, fontWeight: 700 }}>Trade Replay</span>
        <span style={{ padding: "2px 7px", borderRadius: 5, border: "1px solid rgba(197,164,109,.3)", background: "rgba(197,164,109,.12)", color: "#C5A46D", fontSize: 9.5, fontWeight: 800 }}>{tf}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block", width: "100%", aspectRatio: "1 / 1", height: "auto" }}>
        <rect x={left + step * Math.min(openIdx, closeIdx)} y={top} width={Math.max(step, step * (Math.abs(closeIdx - openIdx) + 1))} height={bottom - top} fill={trade.netProfit >= 0 ? "rgba(45,245,163,.075)" : "rgba(255,90,115,.075)"} />
        {[0,1,2,3,4].map((n) => <line key={n} x1={left} x2={right} y1={top + (bottom-top)*n/4} y2={top + (bottom-top)*n/4} stroke="rgba(255,255,255,.07)" />)}
        {visibleLevels.map((level) => {
          const yy = y(level.value);
          return <g key={level.label}><line x1={left} x2={right} y1={yy} y2={yy} stroke={level.color} strokeDasharray="7 5" strokeWidth="1.3" opacity=".9" /><text x={right+9} y={yy+4} fill={level.color} fontSize="10" fontWeight="700">{level.label} {formatPrice(level.value)}</text></g>;
        })}
        {candles.map((bar,index) => {
          const cx = left + step*index + step/2;
          const color = bar.close >= bar.open ? "#2DF5A3" : "#FF5A73";
          const yOpen = y(bar.open), yClose = y(bar.close);
          return <g key={`${bar.time}-${index}`}><line x1={cx} x2={cx} y1={y(bar.high)} y2={y(bar.low)} stroke={color} strokeWidth="1.2" /><rect x={cx-bodyW/2} y={Math.min(yOpen,yClose)} width={bodyW} height={Math.max(1.5,Math.abs(yOpen-yClose))} fill={color} rx="1" /></g>;
        })}
        <line x1={left + step*(openIdx+.5)} x2={left + step*(openIdx+.5)} y1={top} y2={bottom} stroke="#C5A46D" strokeDasharray="2 4" />
        <line x1={left + step*(closeIdx+.5)} x2={left + step*(closeIdx+.5)} y1={top} y2={bottom} stroke="#8CB4FF" strokeDasharray="2 4" />
        <text x={left} y={H-12} fill="#A5A7A8" fontSize="10">{formatTradeTime(candles[0].time)}</text>
        <text x={right} y={H-12} fill="#A5A7A8" fontSize="10" textAnchor="end">{formatTradeTime(candles[candles.length-1].time)}</text>
      </svg>
      {!coverage && <div style={{ padding: "0 11px 10px", color: "#C5A46D", fontSize: 10.5 }}>Sebagian rentang waktu trade tidak tercakup oleh candle yang tersimpan.</div>}
    </div>
  );
}

function SignalBucketColumn({
  title,
  subtitle,
  badgeText,
  badgeTone,
  emptyText,
  list,
  barsMap,
}: {
  title: string;
  subtitle: string;
  badgeText: string;
  badgeTone: "live" | "pending";
  emptyText: string;
  list: SignalItem[];
  barsMap: Record<string, OhlcTuple[]>;
}) {
  const layerSelectId = useId();
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [chartOpen, setChartOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const safeIdx = list.length > 0 ? Math.min(selectedIdx, list.length - 1) : 0;
  const active = list[safeIdx] ?? null;

  async function handleCopySetup(item: SignalItem) {
    const text = buildSignalShareText(item);
    const ok = await copyTextWithFallback(text);
    if (ok) {
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(null), 2200);
    }
  }

  async function handleShareSetup(item: SignalItem) {
    const text = buildSignalShareText(item);
    await shareTextOrWhatsapp(
      `${item.symbol} ${item.orderType} — Golden Break Capital`,
      text
    );
  }

  return (
    <div
      style={{
        boxSizing: "border-box",
        minWidth: 0,
        background: "#1C2024",
        border: "1px solid rgba(197, 164, 109, 0.2)",
        borderRadius: 14,
        padding: 14,
        display: "flex",
        flexDirection: "column",
        gap: 10,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        <div>
          <b style={{ color: "#F2EFE8", fontSize: 14, display: "block" }}>{title}</b>
          <span style={{ fontSize: 11.5, color: "#A5A7A8" }}>{subtitle}</span>
        </div>

        <span
          style={{
            fontSize: 10.5,
            fontWeight: 700,
            padding: "3px 9px",
            borderRadius: 99,
            background:
              badgeTone === "live"
                ? "rgba(45, 245, 163, 0.14)"
                : "rgba(197, 164, 109, 0.16)",
            color: badgeTone === "live" ? "#2DF5A3" : "#C5A46D",
          }}
        >
          {list.length} {badgeText}
        </span>
      </div>

      {list.length > 1 && (
        <div>
          <label
            htmlFor={layerSelectId}
            style={{
              display: "block",
              fontSize: 11,
              color: "#A5A7A8",
              marginBottom: 4,
            }}
          >
            Pilih Layer / Posisi ({list.length} aktif):
          </label>
          <select
            id={layerSelectId}
            value={safeIdx}
            onChange={(e) => {
              setSelectedIdx(Number(e.target.value));
              setChartOpen(false);
            }}
            style={{
              width: "100%",
              padding: "7px 10px",
              borderRadius: 8,
              background: "#101214",
              color: "#F2EFE8",
              border: "1px solid rgba(197, 164, 109, 0.35)",
              fontSize: 12,
              fontFamily: "var(--font-mono, monospace)",
            }}
          >
            {list.map((item, idx) => {
              const pnlText =
                item.floatingPct !== null
                  ? ` · ${item.floatingPct >= 0 ? "+" : ""}${item.floatingPct.toFixed(2)}%`
                  : "";
              return (
                <option key={item.id} value={idx}>
                  Layer #{idx + 1} · {item.symbol} {item.orderType} @ {formatPrice(item.entry)}
                  {pnlText}
                </option>
              );
            })}
          </select>
        </div>
      )}

      {!active ? (
        <div
          style={{
            padding: 16,
            borderRadius: 10,
            background: "#101214",
            border: "1px solid rgba(255,255,255,0.05)",
            fontSize: 12.5,
            color: "#A5A7A8",
          }}
        >
          {emptyText}
        </div>
      ) : (
        <div
          style={{
            background: "#14171A",
            border: "1px solid rgba(255,255,255,0.06)",
            borderRadius: 12,
            padding: 12,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 8,
              marginBottom: 10,
              flexWrap: "wrap",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <b style={{ color: "#F2EFE8", fontSize: 14.5 }}>{active.symbol}</b>
              <span
                style={{
                  fontSize: 10.5,
                  fontWeight: 700,
                  padding: "2px 7px",
                  borderRadius: 6,
                  background:
                    active.dir === "BUY"
                      ? "rgba(45, 245, 163, 0.14)"
                      : "rgba(255, 90, 115, 0.14)",
                  color: active.dir === "BUY" ? "#2DF5A3" : "#FF5A73",
                }}
              >
                {active.orderType}
              </span>
              {list.length > 1 && (
                <span
                  style={{
                    fontSize: 10,
                    padding: "2px 6px",
                    borderRadius: 5,
                    background: "rgba(197, 164, 109, 0.14)",
                    color: "#C5A46D",
                  }}
                >
                  Layer #{active.layerIndex}
                </span>
              )}
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                flexWrap: "wrap",
                fontSize: 11,
                color: "#A5A7A8",
                fontFamily: "var(--font-mono, monospace)",
              }}
            >
              {active.currentPrice !== null && active.currentPrice > 0 && (
                <span>
                  Market:{" "}
                  <b style={{ color: "#C5A46D" }}>
                    {formatPrice(active.currentPrice)}
                  </b>
                </span>
              )}
              <span>
                {active.isOpenPosition ? "Hold: " : "Menunggu: "}
                <b style={{ color: "#F2EFE8" }}>
                  {formatHoldingDuration(active.holdingSec)}
                </b>
              </span>
            </div>
          </div>

          {active.missingSlTp && (
            <div
              style={{
                marginBottom: 10,
                padding: "7px 10px",
                borderRadius: 8,
                fontSize: 11.5,
                background: "rgba(255, 90, 115, 0.12)",
                border: "1px solid rgba(255, 90, 115, 0.35)",
                color: "#FF8A9B",
              }}
            >
              SL/TP Belum Dipasang — Gunakan Risk Management
            </div>
          )}

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
              gap: 6,
              fontSize: 12,
              paddingBottom: 10,
              borderBottom: "1px solid rgba(255,255,255,0.06)",
            }}
          >
            <div>
              <span style={{ color: "#A5A7A8", display: "block", fontSize: 10.5 }}>
                Entry
              </span>
              <b style={{ color: "#F2EFE8", fontFamily: "var(--font-mono, monospace)" }}>
                {formatPrice(active.entry)}
              </b>
            </div>
            <div>
              <span style={{ color: "#A5A7A8", display: "block", fontSize: 10.5 }}>
                SL
              </span>
              <b style={{ color: "#FF5A73", fontFamily: "var(--font-mono, monospace)" }}>
                {formatPrice(active.sl)}
              </b>
              {active.slDistance !== null && (
                <span
                  style={{
                    display: "block",
                    fontSize: 10,
                    color: "#A5A7A8",
                    fontFamily: "var(--font-mono, monospace)",
                  }}
                >
                  {active.slDistance} {active.distanceUnit}
                </span>
              )}
            </div>
            <div>
              <span style={{ color: "#A5A7A8", display: "block", fontSize: 10.5 }}>
                TP
              </span>
              <b style={{ color: "#2DF5A3", fontFamily: "var(--font-mono, monospace)" }}>
                {formatPrice(active.tp)}
              </b>
              {active.tpDistance !== null && (
                <span
                  style={{
                    display: "block",
                    fontSize: 10,
                    color: "#A5A7A8",
                    fontFamily: "var(--font-mono, monospace)",
                  }}
                >
                  {active.tpDistance} {active.distanceUnit}
                </span>
              )}
            </div>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
              gap: 6,
              fontSize: 12,
              paddingTop: 10,
            }}
          >
            <div>
              <span style={{ color: "#A5A7A8", display: "block", fontSize: 10.5 }}>
                R:R Ratio
              </span>
              <b style={{ color: "#C5A46D", fontFamily: "var(--font-mono, monospace)" }}>
                {active.rr ?? "—"}
              </b>
            </div>
            <div>
              <span style={{ color: "#A5A7A8", display: "block", fontSize: 10.5 }}>
                Risk (%)
              </span>
              <b style={{ color: "#F2EFE8", fontFamily: "var(--font-mono, monospace)" }}>
                {active.riskPct !== null ? `${active.riskPct.toFixed(2)}%` : "—"}
              </b>
            </div>
            <div>
              <span style={{ color: "#A5A7A8", display: "block", fontSize: 10.5 }}>
                {active.isOpenPosition ? "Floating (%)" : "Status Order"}
              </span>
              {active.isOpenPosition && active.floatingPct !== null ? (
                <b
                  style={{
                    color: active.floatingPct >= 0 ? "#2DF5A3" : "#FF5A73",
                    fontFamily: "var(--font-mono, monospace)",
                  }}
                >
                  {active.floatingPct >= 0 ? "+" : ""}
                  {active.floatingPct.toFixed(2)}%
                </b>
              ) : (
                <b style={{ color: "#C5A46D", fontSize: 11.5 }}>Menunggu Trigger</b>
              )}
            </div>
          </div>

          <div
            style={{
              marginTop: 10,
              paddingTop: 8,
              borderTop: "1px solid rgba(255,255,255,0.06)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 6,
              fontSize: 11.5,
              color: "#A5A7A8",
              flexWrap: "wrap",
            }}
          >
            <div>
              {active.isOpenPosition && active.profitUsd !== null ? (
                <span>
                  {active.volume > 0 ? `${active.volume.toFixed(2)} lot · ` : ""}
                  <b style={{ color: active.profitUsd >= 0 ? "#2DF5A3" : "#FF5A73" }}>
                    {active.profitUsd >= 0 ? "+" : "-"}$
                    {Math.abs(active.profitUsd).toFixed(2)}
                  </b>
                </span>
              ) : (
                <span>
                  {active.volume > 0 ? `${active.volume.toFixed(2)} lot · ` : ""}
                  #{active.ticket}
                </span>
              )}
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={() => handleCopySetup(active)}
                style={{
                  padding: "4px 8px",
                  borderRadius: 6,
                  fontSize: 10.5,
                  lineHeight: 1.2,
                  fontWeight: 600,
                  whiteSpace: "nowrap",
                  cursor: "pointer",
                  border: "1px solid rgba(255,255,255,0.12)",
                  background: "rgba(255,255,255,0.04)",
                  color: copiedId === active.id ? "#2DF5A3" : "#F2EFE8",
                }}
              >
                {copiedId === active.id ? "Tersalin" : "Salin"}
              </button>

              <button
                type="button"
                onClick={() => handleShareSetup(active)}
                style={{
                  padding: "4px 8px",
                  borderRadius: 6,
                  fontSize: 10.5,
                  lineHeight: 1.2,
                  fontWeight: 600,
                  whiteSpace: "nowrap",
                  cursor: "pointer",
                  border: "1px solid rgba(45, 245, 163, 0.35)",
                  background: "rgba(45, 245, 163, 0.1)",
                  color: "#2DF5A3",
                }}
              >
                Share
              </button>

              <button
                type="button"
                onClick={() => setChartOpen((v) => !v)}
                style={{
                  padding: "4px 8px",
                  borderRadius: 6,
                  fontSize: 10.5,
                  lineHeight: 1.2,
                  fontWeight: 600,
                  whiteSpace: "nowrap",
                  cursor: "pointer",
                  border: "1px solid rgba(197, 164, 109, 0.35)",
                  background: chartOpen
                    ? "rgba(197, 164, 109, 0.18)"
                    : "rgba(255,255,255,0.04)",
                  color: "#C5A46D",
                }}
              >
                {chartOpen ? "Tutup" : "Chart"}
              </button>
            </div>
          </div>

          {chartOpen && (
            <SignalOhlcMiniChart
              barsMap={barsMap}
              defaultTf={active.tf}
              entry={active.entry}
              sl={active.sl}
              tp={active.tp}
              openTimeSec={active.timeSec}
              dir={active.dir}
            />
          )}
        </div>
      )}
    </div>
  );
}

export function RealtimeSignalsSection({
  effectiveRank,
}: {
  effectiveRank: number;
}) {
  const { user } = useAuth();
  const canViewSignals = Boolean(user) && effectiveRank >= LEVEL_RANK.verified;
  const canUsePush = Boolean(user) && effectiveRank >= LEVEL_RANK.vip;

  const [running, setRunning] = useState<SignalItem[] | null>(null);
  const [pending, setPending] = useState<SignalItem[] | null>(null);
  const [barsMap, setBarsMap] = useState<Record<string, OhlcTuple[]>>({});
  const [recentAlerts, setRecentAlerts] = useState<AlertFeedEntry[]>([]);
  const [dailyHistory, setDailyHistory] = useState<DailyActivityEntry[]>([]);
  const [selectedHistoryId, setSelectedHistoryId] = useState<string | null>(null);
  const [tradeDetail, setTradeDetail] = useState<TradeDetailApiResponse | null>(null);
  const [tradeDetailLoading, setTradeDetailLoading] = useState(false);
  const [tradeDetailError, setTradeDetailError] = useState<string | null>(null);
  const [feedOpen, setFeedOpen] = useState(true);
  const [accountLabel, setAccountLabel] = useState("MT5 Live");
  const [sessionNow, setSessionNow] = useState("");
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [currentFcmToken, setCurrentFcmToken] = useState<string | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [disablePushBusy, setDisablePushBusy] = useState(false);
  const [testBusy, setTestBusy] = useState(false);
  const [headerCopied, setHeaderCopied] = useState(false);
  const [pushMsg, setPushMsg] = useState<string | null>(null);
  const pushEnabled = Boolean(currentFcmToken);

  // Restore this browser/PWA's own token after reload, but never prompt unless
  // the user has already granted notification permission on this device.
  useEffect(() => {
    let active = true;
    setCurrentFcmToken(null);

    if (
      !user ||
      !canUsePush ||
      typeof window === "undefined" ||
      !("Notification" in window) ||
      Notification.permission !== "granted"
    ) {
      return () => {
        active = false;
      };
    }

    void requestVipFcmToken()
      .then(async (token) => {
        if (!active || !token) return;
        const status = await apiFetch<{ registered: boolean }>(
          user,
          "/api/member/push-token",
          {
            method: "POST",
            body: JSON.stringify({ token, checkOnly: true }),
          }
        );
        if (active && status.registered) setCurrentFcmToken(token);
      })
      .catch((error) => {
        console.warn("[Push] Gagal memulihkan token perangkat ini:", error);
      });

    return () => {
      active = false;
    };
  }, [user, canUsePush]);

  const loadSignals = useCallback(
    async (manual = false) => {
      if (!user || !canViewSignals) return;
      if (!manual && typeof document !== "undefined" && document.hidden) return;
      if (manual) setRefreshing(true);
      try {
        const res = await apiFetch<RealtimeSignalsApiResponse>(
          user,
          "/api/member/realtime-signals"
        );
        setAccountLabel(res.accountLabel);
        setSessionNow(res.sessionNow);
        setConnectionStatus(res.connectionStatus ?? null);
        setUpdatedAt(res.updatedAt ?? Date.now());
        setBarsMap(res.bars ?? {});
        setRunning(res.running ?? []);
        setPending(res.pending ?? []);
        setRecentAlerts(res.recentAlerts ?? []);
        setDailyHistory(res.dailyHistory ?? []);
        setLoadError(null);
      } catch (err) {
        setLoadError(
          (err as Error)?.message || "Gagal memuat data sinyal realtime. Coba refresh kembali."
        );
        setRunning((prev) => prev ?? []);
        setPending((prev) => prev ?? []);
      } finally {
        if (manual) setRefreshing(false);
      }
    },
    [user, canViewSignals]
  );

  useEffect(() => {
    if (!user || !canViewSignals) {
      setRunning(null);
      setPending(null);
      setBarsMap({});
      setRecentAlerts([]);
      setDailyHistory([]);
      setConnectionStatus(null);
      setUpdatedAt(null);
      setLoadError(null);
      return;
    }

    loadSignals(false);
    const timer = window.setInterval(() => {
      loadSignals(false);
    }, 45_000);
    const onVis = () => {
      if (!document.hidden) loadSignals(false);
    };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [user, canViewSignals, loadSignals]);

  async function handleOpenTradeDetail(item: DailyActivityEntry) {
    if (!user || !item.trade || item.source !== "History") return;
    if (selectedHistoryId === item.id) {
      setSelectedHistoryId(null);
      setTradeDetail(null);
      setTradeDetailError(null);
      return;
    }
    setSelectedHistoryId(item.id);
    setTradeDetail(null);
    setTradeDetailError(null);
    setTradeDetailLoading(true);
    try {
      const result = await apiFetch<TradeDetailApiResponse>(
        user,
        `/api/member/realtime-signals/trade-detail?ticket=${encodeURIComponent(item.trade.ticket)}`
      );
      setTradeDetail(result);
    } catch (error) {
      setTradeDetailError((error as Error)?.message || "Gagal memuat detail trade.");
    } finally {
      setTradeDetailLoading(false);
    }
  }

  async function handleEnablePush() {
    if (!user || !canUsePush || pushBusy) return;
    setPushBusy(true);
    setPushMsg(null);
    try {
      const token = await requestVipFcmToken();
      if (!token) {
        setPushMsg(
          "Izin notifikasi ditolak atau browser belum mendukung. Di iPhone, tambahkan web ke Home Screen terlebih dahulu."
        );
        return;
      }
      await apiFetch(user, "/api/member/push-token", {
        method: "POST",
        body: JSON.stringify({ token }),
      });
      setCurrentFcmToken(token);
      setPushMsg("Push Notification VIP aktif untuk perangkat ini.");
    } catch (err) {
      setPushMsg((err as Error).message);
    } finally {
      setPushBusy(false);
    }
  }

  async function handleDisablePush() {
    if (!user || !canUsePush || disablePushBusy) return;
    setDisablePushBusy(true);
    setPushMsg(null);
    try {
      await apiFetch(user, "/api/member/push-token", {
        method: "DELETE",
        body: JSON.stringify({ token: currentFcmToken || "" }),
      });
      setCurrentFcmToken(null);
      setPushMsg("Push Notification VIP dinonaktifkan pada perangkat ini.");
    } catch (err) {
      setPushMsg((err as Error).message);
    } finally {
      setDisablePushBusy(false);
    }
  }

  async function handleTestPush() {
    if (!user || !canUsePush || testBusy) return;
    setTestBusy(true);
    setPushMsg(null);
    try {
      let token = currentFcmToken;
      if (!token) {
        token = await requestVipFcmToken().catch(() => null);
      }

      // The test must target this browser/PWA and register it for real events.
      // Never fall back to another device's stored token and report false success.
      if (!token) {
        setPushMsg(
          "Perangkat ini belum memperoleh token FCM. Izinkan notifikasi dan pastikan PWA/browser mendukung push."
        );
        return;
      }

      await apiFetch(user, "/api/member/push-token", {
        method: "POST",
        body: JSON.stringify({ token }),
      });
      setCurrentFcmToken(token);

      const res = await apiFetch<{ ok: boolean; message: string }>(
        user,
        "/api/member/test-push",
        {
          method: "POST",
          body: JSON.stringify({ token }),
        }
      );
      setPushMsg(res.message || "Tes notifikasi terkirim!");
    } catch (err) {
      setPushMsg((err as Error).message);
    } finally {
      setTestBusy(false);
    }
  }

  function buildAllSignalsShareText(): string {
    const allItems = [...(running ?? []), ...(pending ?? [])];
    if (allItems.length > 0) {
      return allItems.map(buildSignalShareText).join("\n\n---\n\n");
    }
    if (recentAlerts.length > 0) {
      const latest = recentAlerts[0];
      return [
        `*GOLDEN BREAK CAPITAL*`,
        `*Update Terakhir (${accountLabel})*`,
        ``,
        `${latest.title}`,
        `${latest.body}`,
      ].join("\n");
    }
    return [
      `*GOLDEN BREAK CAPITAL*`,
      `*Radar Sinyal (${accountLabel})*`,
      ``,
      `Belum ada posisi aktif maupun pending order saat ini.`,
    ].join("\n");
  }

  async function handleCopyAllSignals() {
    const text = buildAllSignalsShareText();
    const ok = await copyTextWithFallback(text);
    if (ok) {
      setHeaderCopied(true);
      window.setTimeout(() => setHeaderCopied(false), 2200);
    }
  }

  async function handleShareAllSignals() {
    const text = buildAllSignalsShareText();
    await shareTextOrWhatsapp(
      `Realtime Signal — ${accountLabel}`,
      text
    );
  }

  const connStyle = connectionStatus ? getConnectionBadgeStyle(connectionStatus) : null;

  return (
    <section
      className="gb-section"
      aria-label="Realtime Signal"
      style={{ minWidth: 0, maxWidth: "100%" }}
    >
      <div className="gb-section-head">
        <span className="gb-eyebrow">
          <Icon name="trending-up" size={14} /> Realtime Signal
        </span>
        <h2>Eksekusi &amp; Radar Sinyal Langsung</h2>
        <p>
          Terbuka mulai level Verified. Member VIP mendapatkan notifikasi push otomatis
          setiap sinyal dieksekusi.
        </p>
      </div>

      {!canViewSignals ? (
        <div
          style={{
            boxSizing: "border-box",
            width: "100%",
            padding: 20,
            borderRadius: 18,
            background: "linear-gradient(180deg, #1C2024 0%, #101214 100%)",
            border: "1px solid rgba(197, 164, 109, 0.28)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <LevelBadge level="verified" size={16} />
            <LevelBadge level="vip" size={16} />
            <b style={{ color: "#F2EFE8", fontSize: 15 }}>
              Signal Realtime Terkunci untuk Level Member
            </b>
          </div>
          <p style={{ margin: "8px 0 14px", fontSize: 13, color: "#A5A7A8", lineHeight: 1.55 }}>
            Daftar melalui broker/prop firm partner dan verifikasi nomor akun Anda untuk
            membuka akses sinyal real-time (Level Verified) atau Push Notification (Level VIP).
          </p>
          <Link href={!user ? "/terminal" : "/partner"} className="btn btn-primary">
            {!user ? "Masuk untuk Akses" : "Verifikasi Akun Partner"}{" "}
            <Icon name="arrow-right" size={16} />
          </Link>
        </div>
      ) : (
        <div
          style={{
            boxSizing: "border-box",
            width: "100%",
            background: "linear-gradient(180deg, #16191D 0%, #101214 100%)",
            border: "1px solid rgba(197, 164, 109, 0.28)",
            borderRadius: 18,
            padding: 18,
          }}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              paddingBottom: 14,
              borderBottom: "1px solid rgba(255,255,255,0.08)",
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <b style={{ color: "#F2EFE8", fontSize: 15 }}>
                  {accountLabel} {sessionNow ? `· Sesi ${sessionNow}` : ""}
                </b>
                {connectionStatus && connStyle && (
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 5,
                      fontSize: 10,
                      fontWeight: 700,
                      padding: "2px 8px",
                      borderRadius: 99,
                      background: connStyle.bg,
                      border: `1px solid ${connStyle.border}`,
                      color: connStyle.color,
                      letterSpacing: "0.04em",
                    }}
                  >
                    <span
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: "50%",
                        background: connStyle.dot,
                      }}
                    />
                    {connectionStatus}
                  </span>
                )}
              </div>
              <span style={{ fontSize: 12, color: "#A5A7A8", display: "block", marginTop: 2 }}>
                {canUsePush
                  ? "Akses VIP: Signal Web + Push Notification"
                  : "Akses Verified: Signal Web (Upgrade VIP untuk Push Notification)"}
                {updatedAt ? ` · Update ${formatUpdatedAt(updatedAt)}` : ""}
              </span>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                flexWrap: "wrap",
              }}
            >
              <button
                type="button"
                onClick={() => loadSignals(true)}
                disabled={refreshing}
                style={{
                  padding: "5px 9px",
                  borderRadius: 7,
                  fontSize: 11,
                  lineHeight: 1.2,
                  fontWeight: 600,
                  whiteSpace: "nowrap",
                  cursor: refreshing ? "not-allowed" : "pointer",
                  border: "1px solid rgba(255,255,255,0.14)",
                  background: "rgba(255,255,255,0.04)",
                  color: "#F2EFE8",
                  opacity: refreshing ? 0.65 : 1,
                }}
              >
                {refreshing ? "Memuat..." : "Refresh"}
              </button>

              <button
                type="button"
                onClick={handleCopyAllSignals}
                style={{
                  padding: "5px 9px",
                  borderRadius: 7,
                  fontSize: 11,
                  lineHeight: 1.2,
                  fontWeight: 600,
                  whiteSpace: "nowrap",
                  cursor: "pointer",
                  border: "1px solid rgba(255,255,255,0.14)",
                  background: "rgba(255,255,255,0.04)",
                  color: headerCopied ? "#2DF5A3" : "#F2EFE8",
                }}
              >
                {headerCopied ? "Tersalin" : "Salin"}
              </button>

              <button
                type="button"
                onClick={handleShareAllSignals}
                style={{
                  padding: "5px 9px",
                  borderRadius: 7,
                  fontSize: 11,
                  lineHeight: 1.2,
                  fontWeight: 600,
                  whiteSpace: "nowrap",
                  cursor: "pointer",
                  border: "1px solid rgba(45, 245, 163, 0.35)",
                  background: "rgba(45, 245, 163, 0.1)",
                  color: "#2DF5A3",
                }}
              >
                Share
              </button>

              {canUsePush ? (
                <>
                  <button
                    type="button"
                    onClick={handleEnablePush}
                    disabled={pushBusy}
                    style={{
                      padding: "5px 9px",
                      borderRadius: 7,
                      fontSize: 11,
                      lineHeight: 1.2,
                      fontWeight: 600,
                      whiteSpace: "nowrap",
                      cursor: pushBusy ? "not-allowed" : "pointer",
                      border: pushEnabled
                        ? "1px solid rgba(45, 245, 163, 0.35)"
                        : "1px solid rgba(197, 164, 109, 0.5)",
                      background: pushEnabled
                        ? "rgba(45, 245, 163, 0.12)"
                        : "rgba(197, 164, 109, 0.18)",
                      color: pushEnabled ? "#2DF5A3" : "#C5A46D",
                    }}
                  >
                    {pushBusy
                      ? "Aktifkan..."
                      : pushEnabled
                        ? "Notif Aktif"
                        : "Aktifkan Notif"}
                  </button>

                  {pushEnabled && (
                    <button
                      type="button"
                      onClick={handleDisablePush}
                      disabled={disablePushBusy}
                      style={{
                        padding: "5px 9px",
                        borderRadius: 7,
                        fontSize: 11,
                        lineHeight: 1.2,
                        fontWeight: 600,
                        whiteSpace: "nowrap",
                        cursor: disablePushBusy ? "not-allowed" : "pointer",
                        border: "1px solid rgba(255, 90, 115, 0.35)",
                        background: "rgba(255, 90, 115, 0.08)",
                        color: "#FF8A9B",
                      }}
                    >
                      {disablePushBusy ? "Matikan..." : "Matikan"}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleTestPush}
                    disabled={testBusy}
                    style={{
                      padding: "5px 9px",
                      borderRadius: 7,
                      fontSize: 11,
                      lineHeight: 1.2,
                      fontWeight: 600,
                      whiteSpace: "nowrap",
                      cursor: testBusy ? "not-allowed" : "pointer",
                      border: "1px solid rgba(197, 164, 109, 0.28)",
                      background: "rgba(255,255,255,0.04)",
                      color: "#F2EFE8",
                    }}
                  >
                    {testBusy ? "Tes..." : "Tes Notif"}
                  </button>
                </>
              ) : (
                <Link
                  href="/member"
                  style={{
                    padding: "5px 9px",
                    borderRadius: 7,
                    fontSize: 11,
                    lineHeight: 1.2,
                    fontWeight: 600,
                    whiteSpace: "nowrap",
                    textDecoration: "none",
                    border: "1px solid rgba(197, 164, 109, 0.28)",
                    background: "rgba(255,255,255,0.04)",
                    color: "#C5A46D",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                  }}
                >
                  <Icon name="lock" size={12} /> VIP Notif
                </Link>
              )}
            </div>
          </div>

          {loadError && (
            <div
              style={{
                marginTop: 12,
                padding: "10px 12px",
                borderRadius: 10,
                fontSize: 12.5,
                background: "rgba(255, 90, 115, 0.12)",
                border: "1px solid rgba(255, 90, 115, 0.35)",
                color: "#FF8A9B",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 8,
                flexWrap: "wrap",
              }}
            >
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => loadSignals(true)}
                disabled={refreshing}
                style={{
                  padding: "4px 10px",
                  borderRadius: 6,
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: "pointer",
                  border: "1px solid rgba(255, 138, 155, 0.4)",
                  background: "rgba(255, 90, 115, 0.14)",
                  color: "#FFD1D8",
                }}
              >
                Coba Lagi
              </button>
            </div>
          )}

          {pushMsg && (
            <div
              style={{
                marginTop: 12,
                padding: "10px 12px",
                borderRadius: 10,
                fontSize: 12.5,
                background: "rgba(197, 164, 109, 0.12)",
                border: "1px solid rgba(197, 164, 109, 0.28)",
                color: "#F2EFE8",
              }}
            >
              {pushMsg}
            </div>
          )}

          {running === null || pending === null ? (
            <div className="skeleton" style={{ height: 140, borderRadius: 12, marginTop: 14 }} />
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
                gap: 12,
                marginTop: 14,
              }}
            >
              <SignalBucketColumn
                title="Sedang Berjalan"
                subtitle="Posisi aktif yang sedang tereksekusi di MT5"
                badgeText="Posisi"
                badgeTone="live"
                emptyText="Belum ada posisi aktif yang sedang berjalan saat ini."
                list={running}
                barsMap={barsMap}
              />

              <SignalBucketColumn
                title="Pending Order"
                subtitle="Limit / Stop order yang masih aktif menunggu harga"
                badgeText="Order"
                badgeTone="pending"
                emptyText="Belum ada pending limit / stop order aktif saat ini."
                list={pending}
                barsMap={barsMap}
              />
            </div>
          )}

          <div
            style={{
              marginTop: 14,
              paddingTop: 12,
              borderTop: "1px solid rgba(255,255,255,0.08)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 8,
              }}
            >
              <div>
                <span style={{ fontSize: 12.5, fontWeight: 700, color: "#F2EFE8" }}>
                  Riwayat Signal Hari Ini ({dailyHistory.length})
                </span>
                <span style={{ display: "block", marginTop: 2, fontSize: 10.5, color: "#A5A7A8" }}>
                  Sumber: Posisi · Order · History — pergantian hari 00.00 WIB
                </span>
              </div>
              <button
                type="button"
                onClick={() => setFeedOpen((v) => !v)}
                style={{
                  padding: "4px 10px",
                  borderRadius: 7,
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: "pointer",
                  border: "1px solid rgba(197, 164, 109, 0.3)",
                  background: "rgba(255,255,255,0.04)",
                  color: "#C5A46D",
                }}
              >
                {feedOpen ? "Sembunyikan Riwayat" : "Lihat Riwayat"}
              </button>
            </div>

            {feedOpen && (
              dailyHistory.length === 0 ? (
                <div
                  style={{
                    marginTop: 10,
                    padding: "10px 12px",
                    borderRadius: 10,
                    background: "#14171A",
                    border: "1px solid rgba(255,255,255,0.06)",
                    fontSize: 12,
                    color: "#A5A7A8",
                  }}
                >
                  Belum ada aktivitas trading hari ini dari tab Posisi, Order, atau History.
                </div>
              ) : (
                <div
                  style={{
                    marginTop: 10,
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                    maxHeight: 280,
                    overflowY: "auto",
                  }}
                >
                  {dailyHistory.map((item) => {
                    const accent = item.source === "Posisi"
                      ? { borderLeft: "#4DA3FF", badgeBg: "rgba(77, 163, 255, 0.14)", badgeColor: "#7AB8FF" }
                      : item.source === "Order"
                        ? { borderLeft: "#C5A46D", badgeBg: "rgba(197, 164, 109, 0.16)", badgeColor: "#C5A46D" }
                        : { borderLeft: "#2DF5A3", badgeBg: "rgba(45, 245, 163, 0.14)", badgeColor: "#2DF5A3" };
                    const isExpandable = item.source === "History" && Boolean(item.trade);
                    const isSelected = selectedHistoryId === item.id;
                    const bodyParts = item.body.split(" · ");
                    const lastBodyPart = bodyParts[bodyParts.length - 1]?.trim().toUpperCase();
                    const tradeStatus = (lastBodyPart === "TP" || lastBodyPart === "SL" ? bodyParts.pop() : "") ?? "";
                    const summaryBody = bodyParts.join(" · ").replace(/^Ticket\s*/i, "");
                    const statusStyle = tradeStatus.toUpperCase() === "TP"
                      ? { background: "rgba(45,245,163,.14)", color: "#2DF5A3", border: "1px solid rgba(45,245,163,.28)" }
                      : { background: "rgba(255,90,115,.13)", color: "#FF8A9B", border: "1px solid rgba(255,90,115,.28)" };
                    const detail = tradeDetail?.trade;
                    const detailRows: [string, string][] = detail ? [
                      ["Ticket", `#${detail.ticket}`],
                      ["Volume", `${detail.volume || "—"} lot`],
                      ["Entry", formatPrice(detail.entry)],
                      ["Exit", formatPrice(detail.close)],
                      ["Stop Loss", detail.sl > 0 ? formatPrice(detail.sl) : "Tidak tercatat"],
                      ["Take Profit", detail.tp > 0 ? formatPrice(detail.tp) : "Tidak tercatat"],
                      ["SL awal", detail.initialSl > 0 ? formatPrice(detail.initialSl) : "—"],
                      ["TP awal", detail.initialTp > 0 ? formatPrice(detail.initialTp) : "—"],
                      ["RR aktual", detail.rNet !== null ? `${detail.rNet.toFixed(2)}R` : detail.rMultiple !== null ? `${detail.rMultiple.toFixed(2)}R` : "Tidak tersedia"],
                      ["Initial risk", detail.initialRiskMoney > 0 ? detail.initialRiskMoney.toFixed(2) : "Tidak tercatat"],
                      ["Gross P/L", `${detail.profit >= 0 ? "+" : ""}${detail.profit.toFixed(2)}`],
                      ["Swap", detail.swap.toFixed(2)],
                      ["Commission", detail.commission.toFixed(2)],
                      ["Net P/L", `${detail.netProfit >= 0 ? "+" : ""}${detail.netProfit.toFixed(2)}`],
                      ["Waktu buka", formatTradeTime(detail.openTimeSec)],
                      ["Waktu tutup", formatTradeTime(detail.closeTimeSec)],
                      ["Durasi", formatHoldingDuration(detail.durationSec)],
                      ["Exit reason", detail.exitReason || "Tidak tercatat"],
                    ] : [];
                    return (
                      <div key={item.id}>
                        <div
                          role={isExpandable ? "button" : undefined}
                          tabIndex={isExpandable ? 0 : undefined}
                          aria-expanded={isExpandable ? isSelected : undefined}
                          onClick={isExpandable ? () => handleOpenTradeDetail(item) : undefined}
                          onKeyDown={isExpandable ? (event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              handleOpenTradeDetail(item);
                            }
                          } : undefined}
                          style={{
                            padding: "8px 10px",
                            borderRadius: 9,
                            background: "#14171A",
                            border: "1px solid rgba(255,255,255,0.07)",
                            borderLeft: `3px solid ${accent.borderLeft}`,
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "flex-start",
                            gap: 10,
                            cursor: isExpandable ? "pointer" : "default",
                          }}
                        >
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                              <span style={{ fontSize: 9.5, fontWeight: 700, padding: "2px 6px", borderRadius: 4, background: accent.badgeBg, color: accent.badgeColor }}>
                                {item.source}
                              </span>
                              <b style={{ color: "#F2EFE8", fontSize: 12 }}>{item.title}</b>
                              {tradeStatus && <span style={{ ...statusStyle, fontSize: 9, fontWeight: 800, padding: "2px 6px", borderRadius: 4, letterSpacing: ".02em" }}>{tradeStatus}</span>}
                            </div>
                            <span style={{ color: "#A5A7A8", fontSize: 11, display: "block", marginTop: 4, lineHeight: 1.45 }}>
                              {summaryBody}
                            </span>
                          </div>
                          <div style={{ flexShrink: 0, display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 5 }}>
                            <span style={{ fontSize: 10, color: "#A5A7A8", whiteSpace: "nowrap", fontFamily: "var(--font-mono, monospace)" }}>
                              {formatWibTime(item.at)}
                            </span>
                            {isExpandable && <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "3px 7px", borderRadius: 5, border: "1px solid rgba(197,164,109,.25)", background: "rgba(197,164,109,.08)", fontSize: 10, fontWeight: 700, color: "#C5A46D" }}><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H17a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3H6.5A2.5 2.5 0 0 1 4 17.5z"/><path d="M8 8h8M8 12h5M15 16l2 2 4-4"/></svg>{isSelected ? "Tutup" : "Detail"}</span>}
                          </div>
                        </div>
                        {isSelected && (
                          <div style={{ marginTop: 5, padding: 9, borderRadius: 8, background: "#101214", border: "1px solid rgba(197,164,109,.22)" }}>
                            {tradeDetailLoading ? (
                              <div style={{ color: "#A5A7A8", fontSize: 12 }}>Memuat detail trade dan candle OHLC…</div>
                            ) : tradeDetailError ? (
                              <div style={{ color: "#FF8A9B", fontSize: 12 }}>{tradeDetailError}</div>
                            ) : detail ? (
                              <>
                                <div style={{ display: "grid", gridTemplateColumns: "minmax(0, .92fr) minmax(0, 1.08fr)", alignItems: "start", gap: 8 }}>
                                  <div style={{ minWidth: 0 }}>
                                    <TradeReplayChart key={detail.ticket} bars={tradeDetail?.bars ?? []} trade={detail} />
                                  </div>
                                  <div style={{ minWidth: 0, display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 5 }}>
                                    {detailRows.map(([label, value]) => (
                                      <div key={label} style={{ minWidth: 0, padding: "5px 6px", borderRadius: 6, background: "#181C20", border: "1px solid rgba(255,255,255,.05)" }}>
                                        <span style={{ display: "block", fontSize: 8.5, color: "#858B91", marginBottom: 2, lineHeight: 1.25 }}>{label}</span>
                                        <b style={{ display: "block", fontSize: 10, lineHeight: 1.35, color: label === "Net P/L" ? (detail.netProfit >= 0 ? "#2DF5A3" : "#FF5A73") : "#F2EFE8", overflowWrap: "anywhere" }}>{value}</b>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </>
                            ) : (
                              <div style={{ color: "#A5A7A8", fontSize: 12 }}>Detail trade tidak ditemukan.</div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )
            )}
          </div>
        </div>
      )}
    </section>
  );
}
