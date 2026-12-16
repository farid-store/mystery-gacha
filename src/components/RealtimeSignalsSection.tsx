"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";
import { requestVipFcmToken } from "@/lib/firebase/client";
import { Icon, LevelBadge } from "@/components/Icon";
import { LEVEL_RANK } from "@/lib/brand";

type OhlcTuple = [number, number, number, number, number, number];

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

function formatRelativeTime(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return `${diffSec}d lalu`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m lalu`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}j lalu`;
  return `${Math.floor(hrs / 24)}h lalu`;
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

  const lines = [
    `*GOLDEN BREAK CAPITAL*`,
    `*${item.symbol} — ${item.orderType}*`,
    ``,
    `Entry : ${formatPrice(item.entry)}`,
    `SL : ${slText}`,
    `TP : ${tpText}`,
  ];

  if (item.rr) lines.push(`R:R : ${item.rr}`);
  if (item.riskPct !== null) lines.push(`Risk : ${item.riskPct.toFixed(2)}%`);

  lines.push(``, `Tetap jaga risk masing-masing.`);

  return lines.join("\n");
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Lanjut ke fallback textarea
    }
  }
  if (typeof document !== "undefined") {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
  return false;
}

async function shareOrWhatsappText(title: string, text: string): Promise<void> {
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ title, text });
      return;
    } catch {
      // Fallback ke WhatsApp jika dibatalkan atau tidak didukung
    }
  }
  const waUrl = `[https://wa.me/?text=$](https://wa.me/?text=$){encodeURIComponent(text)}`;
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
          marginTop: 8,
          padding: 10,
          borderRadius: 8,
          background: "#101214",
          border: "1px solid rgba(255,255,255,0.06)",
          fontSize: 11,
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
  const H = 180;
  const plotLeft = 10;
  const plotRight = 358;
  const plotTop = 12;
  const plotBottom = 164;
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
        marginTop: 8,
        borderRadius: 8,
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
          padding: "5px 8px",
          borderBottom: "1px solid rgba(255,255,255,0.06)",
          background: "#16191D",
          gap: 6,
          flexWrap: "wrap",
        }}
      >
        <span style={{ fontSize: 10.5, color: "#A5A7A8" }}>
          Replay OHLC · <b style={{ color: "#F2EFE8" }}>{tf}</b>
        </span>
        <div style={{ display: "flex", gap: 3, flexWrap: "wrap" }}>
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
                  padding: "2px 6px",
                  borderRadius: 5,
                  fontSize: 10,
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
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [chartOpen, setChartOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const safeIdx = list.length > 0 ? Math.min(selectedIdx, list.length - 1) : 0;
  const active = list[safeIdx] ?? null;

  async function handleCopySetup(item: SignalItem) {
    const ok = await copyTextToClipboard(buildSignalShareText(item));
    if (ok) {
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(null), 2200);
    }
  }

  async function handleShareSetup(item: SignalItem) {
    await shareOrWhatsappText(
      `${item.symbol} ${item.orderType} — Golden Break Capital`,
      buildSignalShareText(item)
    );
  }

  return (
    <div
      style={{
        boxSizing: "border-box",
        minWidth: 0,
        background: "#1C2024",
        border: "1px solid rgba(197, 164, 109, 0.18)",
        borderRadius: 12,
        padding: 12,
        display: "flex",
        flexDirection: "column",
        gap: 8,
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
        <div style={{ minWidth: 0 }}>
          <b style={{ color: "#F2EFE8", fontSize: 13, lineHeight: 1.3, display: "block" }}>
            {title}
          </b>
          <span style={{ fontSize: 11, color: "#A5A7A8", lineHeight: 1.35, display: "block" }}>
            {subtitle}
          </span>
        </div>

        <span
          style={{
            flexShrink: 0,
            fontSize: 10,
            fontWeight: 700,
            padding: "3px 8px",
            borderRadius: 99,
            lineHeight: 1.2,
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
            style={{
              display: "block",
              fontSize: 10.5,
              color: "#A5A7A8",
              marginBottom: 4,
            }}
          >
            Layer aktif ({list.length}):
          </label>
          <select
            value={safeIdx}
            onChange={(e) => {
              setSelectedIdx(Number(e.target.value));
              setChartOpen(false);
            }}
            style={{
              width: "100%",
              padding: "6px 8px",
              borderRadius: 7,
              background: "#101214",
              color: "#F2EFE8",
              border: "1px solid rgba(197, 164, 109, 0.3)",
              fontSize: 11,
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
                  #{idx + 1} · {item.symbol} {item.orderType} @ {formatPrice(item.entry)}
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
            padding: "12px 10px",
            borderRadius: 8,
            background: "#101214",
            border: "1px solid rgba(255,255,255,0.05)",
            fontSize: 11.5,
            lineHeight: 1.45,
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
            borderRadius: 10,
            padding: 10,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 6,
              marginBottom: 8,
              flexWrap: "wrap",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap" }}>
              <b style={{ color: "#F2EFE8", fontSize: 13.5 }}>{active.symbol}</b>
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  padding: "2px 6px",
                  borderRadius: 5,
                  lineHeight: 1.2,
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
                    lineHeight: 1.2,
                    background: "rgba(197, 164, 109, 0.14)",
                    color: "#C5A46D",
                  }}
                >
                  L#{active.layerIndex}
                </span>
              )}
            </div>

            <span
              style={{
                fontSize: 10.5,
                color: "#A5A7A8",
                fontFamily: "var(--font-mono, monospace)",
              }}
            >
              {active.isOpenPosition ? "Hold " : "Wait "}
              <b style={{ color: "#F2EFE8" }}>{formatHoldingDuration(active.holdingSec)}</b>
            </span>
          </div>

          {active.missingSlTp && (
            <div
              style={{
                marginBottom: 8,
                padding: "6px 8px",
                borderRadius: 7,
                fontSize: 11,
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
              fontSize: 11.5,
              paddingBottom: 8,
              borderBottom: "1px solid rgba(255,255,255,0.06)",
            }}
          >
            <div>
              <span style={{ color: "#A5A7A8", display: "block", fontSize: 10 }}>Entry</span>
              <b style={{ color: "#F2EFE8", fontFamily: "var(--font-mono, monospace)" }}>
                {formatPrice(active.entry)}
              </b>
            </div>
            <div>
              <span style={{ color: "#A5A7A8", display: "block", fontSize: 10 }}>SL</span>
              <b style={{ color: "#FF5A73", fontFamily: "var(--font-mono, monospace)" }}>
                {formatPrice(active.sl)}
              </b>
              {active.slDistance !== null && (
                <span
                  style={{
                    display: "block",
                    fontSize: 9.5,
                    color: "#A5A7A8",
                    fontFamily: "var(--font-mono, monospace)",
                  }}
                >
                  {active.slDistance} {active.distanceUnit}
                </span>
              )}
            </div>
            <div>
              <span style={{ color: "#A5A7A8", display: "block", fontSize: 10 }}>TP</span>
              <b style={{ color: "#2DF5A3", fontFamily: "var(--font-mono, monospace)" }}>
                {formatPrice(active.tp)}
              </b>
              {active.tpDistance !== null && (
                <span
                  style={{
                    display: "block",
                    fontSize: 9.5,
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
              fontSize: 11.5,
              paddingTop: 8,
            }}
          >
            <div>
              <span style={{ color: "#A5A7A8", display: "block", fontSize: 10 }}>R:R</span>
              <b style={{ color: "#C5A46D", fontFamily: "var(--font-mono, monospace)" }}>
                {active.rr ?? "—"}
              </b>
            </div>
            <div>
              <span style={{ color: "#A5A7A8", display: "block", fontSize: 10 }}>Risk</span>
              <b style={{ color: "#F2EFE8", fontFamily: "var(--font-mono, monospace)" }}>
                {active.riskPct !== null ? `${active.riskPct.toFixed(2)}%` : "—"}
              </b>
            </div>
            <div>
              <span style={{ color: "#A5A7A8", display: "block", fontSize: 10 }}>
                {active.isOpenPosition ? "Floating" : "Status"}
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
                <b style={{ color: "#C5A46D", fontSize: 11 }}>Pending</b>
              )}
            </div>
          </div>

          <div
            style={{
              marginTop: 8,
              paddingTop: 8,
              borderTop: "1px solid rgba(255,255,255,0.06)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 6,
              fontSize: 11,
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
                  {active.volume > 0 ? `${active.volume.toFixed(2)} lot · ` : ""}#
                  {active.ticket}
                </span>
              )}
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <button
                type="button"
                onClick={() => handleCopySetup(active)}
                style={{
                  padding: "4px 8px",
                  borderRadius: 6,
                  fontSize: 10.5,
                  fontWeight: 600,
                  lineHeight: 1.2,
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
                  fontWeight: 600,
                  lineHeight: 1.2,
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
                  fontWeight: 600,
                  lineHeight: 1.2,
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
            <SignalOhlcMiniChart barsMap="{barsMap}" defaultTf="{active.tf}" dir="{active.dir}" entry="{active.entry}" openTimeSec="{active.timeSec}" sl="{active.sl}" tp="{active.tp}"/>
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
  const [feedOpen, setFeedOpen] = useState(true);
  const [accountLabel, setAccountLabel] = useState("MT5 Live");
  const [sessionNow, setSessionNow] = useState("");
  const [pushEnabled, setPushEnabled] = useState(false);
  const [currentFcmToken, setCurrentFcmToken] = useState<string | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [testBusy, setTestBusy] = useState(false);
  const [headerCopied, setHeaderCopied] = useState(false);
  const [pushMsg, setPushMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !canViewSignals) {
      setRunning(null);
      setPending(null);
      setBarsMap({});
      setRecentAlerts([]);
      return;
    }

    let active = true;

    async function loadSignals() {
      if (document.hidden || !user) return;
      try {
        const res = await apiFetch<{
          accountLabel: string;
          sessionNow: string;
          pushEnabled: boolean;
          bars: Record<string, OhlcTuple[]>;
          running: SignalItem[];
          pending: SignalItem[];
          recentAlerts?: AlertFeedEntry[];
        }>(user, "/api/member/realtime-signals");
        if (!active) return;
        setAccountLabel(res.accountLabel);
        setSessionNow(res.sessionNow);
        setPushEnabled(res.pushEnabled);
        setBarsMap(res.bars ?? {});
        setRunning(res.running ?? []);
        setPending(res.pending ?? []);
        setRecentAlerts(res.recentAlerts ?? []);
      } catch {
        if (active) {
          setRunning([]);
          setPending([]);
        }
      }
    }

    loadSignals();
    const timer = window.setInterval(loadSignals, 45_000);
    const onVis = () => {
      if (!document.hidden) loadSignals();
    };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [user, canViewSignals]);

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
      setPushEnabled(true);
      setPushMsg("Push Notification VIP aktif untuk perangkat ini.");
    } catch (err) {
      setPushMsg((err as Error).message);
    } finally {
      setPushBusy(false);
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
        if (token) setCurrentFcmToken(token);
      }
      const res = await apiFetch<{ ok: boolean; message: string }>(
        user,
        "/api/member/test-push",
        {
          method: "POST",
          body: JSON.stringify({ token: token || "" }),
        }
      );
      setPushMsg(res.message || "Tes notifikasi terkirim!");
    } catch (err) {
      setPushMsg((err as Error).message);
    } finally {
      setTestBusy(false);
    }
  }

  function buildRadarText(): string {
    const activeSignals = [...(running ?? []), ...(pending ?? [])];
    if (activeSignals.length > 0) {
      return activeSignals.map(buildSignalShareText).join("\n\n---\n\n");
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

  async function handleCopyRadar() {
    const ok = await copyTextToClipboard(buildRadarText());
    if (ok) {
      setHeaderCopied(true);
      window.setTimeout(() => setHeaderCopied(false), 2200);
    }
  }

  async function handleShareRadar() {
    await shareOrWhatsappText(
      `Realtime Signal — ${accountLabel}`,
      buildRadarText()
    );
  }

  return (
    <section
      className="gb-section"
      aria-label="Realtime Signal"
      style={{ minWidth: 0, maxWidth: "100%" }}
    >
      <div className="gb-section-head">
        <span className="gb-eyebrow">
          <Icon name="trending-up" size="{14}"/> Realtime Signal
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
            padding: 16,
            borderRadius: 14,
            background: "linear-gradient(180deg, #1C2024 0%, #101214 100%)",
            border: "1px solid rgba(197, 164, 109, 0.25)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <LevelBadge level="verified" size="{15}"/>
            <LevelBadge level="vip" size="{15}"/>
            <b style={{ color: "#F2EFE8", fontSize: 14 }}>
              Signal Realtime Terkunci untuk Level Member
            </b>
          </div>
          <p style={{ margin: "8px 0 12px", fontSize: 12.5, color: "#A5A7A8", lineHeight: 1.5 }}>
            Daftar melalui broker/prop firm partner dan verifikasi nomor akun Anda untuk
            membuka akses sinyal real-time (Level Verified) atau Push Notification (Level VIP).
          </p>
          <Link "/partner"} "/terminal" : ? className="btn btn-primary btn-sm" href="{!user">
            {!user ? "Masuk untuk Akses" : "Verifikasi Akun Partner"}{" "}
            <Icon name="arrow-right" size="{15}"/>
          </Link>
        </div>
      ) : (
        <div
          style={{
            boxSizing: "border-box",
            width: "100%",
            background: "linear-gradient(180deg, #16191D 0%, #101214 100%)",
            border: "1px solid rgba(197, 164, 109, 0.24)",
            borderRadius: 14,
            padding: 14,
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              flexWrap: "wrap",
              paddingBottom: 10,
              borderBottom: "1px solid rgba(255,255,255,0.08)",
            }}
          >
            <div style={{ minWidth: 0 }}>
              <b style={{ color: "#F2EFE8", fontSize: 13.5, lineHeight: 1.3, display: "block" }}>
                {accountLabel} {sessionNow ? `· ${sessionNow}` : ""}
              </b>
              <span style={{ fontSize: 11, color: "#A5A7A8", lineHeight: 1.35, display: "block" }}>
                {canUsePush
                  ? "VIP · Signal Web + Push Notif"
                  : "Verified · Signal Web (VIP untuk Push Notif)"}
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
                onClick={handleCopyRadar}
                style={{
                  padding: "6px 10px",
                  borderRadius: 8,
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
                onClick={handleShareRadar}
                style={{
                  padding: "6px 10px",
                  borderRadius: 8,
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
                      padding: "6px 10px",
                      borderRadius: 8,
                      fontSize: 11,
                      lineHeight: 1.2,
                      fontWeight: 600,
                      whiteSpace: "nowrap",
                      cursor: pushBusy ? "not-allowed" : "pointer",
                      border: pushEnabled
                        ? "1px solid rgba(45, 245, 163, 0.35)"
                        : "1px solid rgba(197, 164, 109, 0.45)",
                      background: pushEnabled
                        ? "rgba(45, 245, 163, 0.12)"
                        : "rgba(197, 164, 109, 0.16)",
                      color: pushEnabled ? "#2DF5A3" : "#C5A46D",
                    }}
                  >
                    {pushBusy
                      ? "Aktifkan..."
                      : pushEnabled
                        ? "Notif Aktif"
                        : "Aktifkan Notif"}
                  </button>

                  <button
                    type="button"
                    onClick={handleTestPush}
                    disabled={testBusy}
                    style={{
                      padding: "6px 10px",
                      borderRadius: 8,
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
                <Link "#C5A46D", "1px "6px "center", "inline-flex", "none", "nowrap", "rgba(255,255,255,0.04)", 0.28)", 1.2, 109, 10px", 11, 164, 4, 600, 8, alignItems: background: border: borderRadius: color: display: fontSize: fontWeight: gap: href="/member" lineHeight: padding: rgba(197, solid style="{{" textDecoration: whiteSpace: }}>
                  <Icon name="lock" size="{12}"/> VIP Notif
                </Link>
              )}
            </div>
          </div>

          {pushMsg && (
            <div
              style={{
                padding: "8px 10px",
                borderRadius: 8,
                fontSize: 11.5,
                lineHeight: 1.4,
                background: "rgba(197, 164, 109, 0.12)",
                border: "1px solid rgba(197, 164, 109, 0.28)",
                color: "#F2EFE8",
              }}
            >
              {pushMsg}
            </div>
          )}

          {running === null || pending === null ? (
            <div className="skeleton" style={{ height: 120, borderRadius: 10 }} />
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                gap: 10,
              }}
            >
              <SignalBucketColumn badgeText="Posisi" badgeTone="live" barsMap="{barsMap}" emptyText="Belum ada posisi aktif yang sedang berjalan saat ini." list="{running}" subtitle="Posisi aktif yang sedang tereksekusi di MT5" title="Sedang Berjalan"/>

              <SignalBucketColumn badgeText="Order" badgeTone="pending" barsMap="{barsMap}" emptyText="Belum ada pending limit / stop order aktif saat ini." list="{pending}" subtitle="Limit / Stop order yang masih aktif menunggu harga" title="Pending Order"/>
            </div>
          )}

          <div
            style={{
              boxSizing: "border-box",
              background: "#1C2024",
              border: "1px solid rgba(197, 164, 109, 0.18)",
              borderRadius: 12,
              padding: 12,
              display: "flex",
              flexDirection: "column",
              gap: 8,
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
                <b style={{ color: "#F2EFE8", fontSize: 12.5, lineHeight: 1.3, display: "block" }}>
                  Riwayat Signal &amp; Notif ({recentAlerts.length})
                </b>
                <span style={{ fontSize: 11, color: "#A5A7A8" }}>
                  Log sinyal masuk, update SL/TP, BE, dan penutupan
                </span>
              </div>

              <button
                type="button"
                onClick={() => setFeedOpen((v) => !v)}
                style={{
                  padding: "5px 9px",
                  borderRadius: 7,
                  fontSize: 10.5,
                  fontWeight: 600,
                  lineHeight: 1.2,
                  cursor: "pointer",
                  border: "1px solid rgba(197, 164, 109, 0.3)",
                  background: "rgba(255,255,255,0.04)",
                  color: "#C5A46D",
                  whiteSpace: "nowrap",
                }}
              >
                {feedOpen ? "Tutup" : "Buka"}
              </button>
            </div>

            {feedOpen && (
              recentAlerts.length === 0 ? (
                <div
                  style={{
                    padding: "10px",
                    borderRadius: 8,
                    background: "#101214",
                    border: "1px solid rgba(255,255,255,0.05)",
                    fontSize: 11.5,
                    color: "#A5A7A8",
                  }}
                >
                  Belum ada riwayat sinyal atau notifikasi tercatat.
                </div>
              ) : (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                    maxHeight: 240,
                    overflowY: "auto",
                  }}
                >
                  {recentAlerts.map((item) => (
                    <div
                      key={item.id}
                      style={{
                        padding: "8px 10px",
                        borderRadius: 8,
                        background: "#14171A",
                        border: "1px solid rgba(255,255,255,0.06)",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        gap: 8,
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <b style={{ color: "#F2EFE8", fontSize: 11.5, display: "block" }}>
                          {item.title}
                        </b>
                        <span style={{ color: "#A5A7A8", fontSize: 11, lineHeight: 1.35, display: "block" }}>
                          {item.body}
                        </span>
                      </div>
                      <span
                        style={{
                          fontSize: 10,
                          color: "#A5A7A8",
                          whiteSpace: "nowrap",
                          fontFamily: "var(--font-mono, monospace)",
                        }}
                      >
                        {formatRelativeTime(item.at)}
                      </span>
                    </div>
                  ))}
                </div>
              )
            )}
          </div>
        </div>
      )}
    </section>
  );
}
