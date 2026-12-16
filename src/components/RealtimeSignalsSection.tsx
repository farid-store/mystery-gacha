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
  rr: string | null;
  riskPct: number | null;
  profitUsd: number | null;
  floatingPct: number | null;
  volume: number;
  timeSec: number;
  holdingSec: number;
  isOpenPosition: boolean;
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

  const safeIdx = list.length > 0 ? Math.min(selectedIdx, list.length - 1) : 0;
  const active = list[safeIdx] ?? null;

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

            <span
              style={{
                fontSize: 11,
                color: "#A5A7A8",
                fontFamily: "var(--font-mono, monospace)",
              }}
            >
              {active.isOpenPosition ? "Hold: " : "Menunggu: "}
              <b style={{ color: "#F2EFE8" }}>
                {formatHoldingDuration(active.holdingSec)}
              </b>
            </span>
          </div>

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
            </div>
            <div>
              <span style={{ color: "#A5A7A8", display: "block", fontSize: 10.5 }}>
                TP
              </span>
              <b style={{ color: "#2DF5A3", fontFamily: "var(--font-mono, monospace)" }}>
                {formatPrice(active.tp)}
              </b>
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
              gap: 8,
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

            <button
              type="button"
              onClick={() => setChartOpen((v) => !v)}
              style={{
                padding: "4px 10px",
                borderRadius: 7,
                fontSize: 11,
                fontWeight: 600,
                cursor: "pointer",
                border: "1px solid rgba(197, 164, 109, 0.35)",
                background: chartOpen
                  ? "rgba(197, 164, 109, 0.18)"
                  : "rgba(255,255,255,0.04)",
                color: "#C5A46D",
              }}
            >
              {chartOpen
                ? "Sembunyikan Chart"
                : active.isOpenPosition
                  ? "Live Chart (M1)"
                  : "Tampilkan Chart"}
            </button>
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
  const [accountLabel, setAccountLabel] = useState("MT5 Live");
  const [sessionNow, setSessionNow] = useState("");
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMsg, setPushMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !canViewSignals) {
      setRunning(null);
      setPending(null);
      setBarsMap({});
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
        }>(user, "/api/member/realtime-signals");
        if (!active) return;
        setAccountLabel(res.accountLabel);
        setSessionNow(res.sessionNow);
        setPushEnabled(res.pushEnabled);
        setBarsMap(res.bars ?? {});
        setRunning(res.running ?? []);
        setPending(res.pending ?? []);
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
      setPushEnabled(true);
      setPushMsg("Push Notification VIP aktif untuk perangkat ini.");
    } catch (err) {
      setPushMsg((err as Error).message);
    } finally {
      setPushBusy(false);
    }
  }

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
              <b style={{ color: "#F2EFE8", fontSize: 15, display: "block" }}>
                {accountLabel} {sessionNow ? `· Sesi ${sessionNow}` : ""}
              </b>
              <span style={{ fontSize: 12, color: "#A5A7A8" }}>
                {canUsePush
                  ? "Akses VIP: Signal Web + Push Notification"
                  : "Akses Verified: Signal Web (Upgrade VIP untuk Push Notification)"}
              </span>
            </div>

            {canUsePush ? (
              <button
                type="button"
                onClick={handleEnablePush}
                disabled={pushBusy}
                className={pushEnabled ? "btn btn-outline" : "btn btn-primary"}
                style={{ flexShrink: 0 }}
              >
                {pushBusy
                  ? "Mengaktifkan..."
                  : pushEnabled
                    ? "Push Notif VIP Aktif"
                    : "Aktifkan Push Notif VIP"}
              </button>
            ) : (
              <Link href="/member" className="btn btn-outline" style={{ flexShrink: 0 }}>
                <Icon name="lock" size={14} /> Push Notif (VIP)
              </Link>
            )}
          </div>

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
                gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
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
        </div>
      )}
    </section>
  );
}
