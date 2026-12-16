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
  symbol: string;
  dir: "BUY" | "SELL";
  status: string;
  statusKind: "fresh" | "running" | "pending";
  tf: string;
  entry: number;
  sl: number;
  tp: number;
  profitUsd: number | null;
  volume: number | null;
  timeSec: number;
  isOpenPosition: boolean;
}

const TF_OPTIONS = ["M1", "M15", "M30", "H1", "H4"] as const;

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
  if (maxP <= minP) {
    maxP = minP + 1;
  }
  const pad = (maxP - minP) * 0.08;
  minP -= pad;
  maxP += pad;

  const W = 440;
  const H = 190;
  const plotLeft = 10;
  const plotRight = 376;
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
                width="60"
                height="16"
                rx="3"
                fill="#1C2024"
                stroke={ln.color}
                strokeWidth="0.7"
              />
              <text
                x={plotRight + 32}
                y={y + 3}
                textAnchor="middle"
                fill={ln.color}
                fontSize="8.5"
                fontFamily="monospace"
                fontWeight="700"
              >
                {ln.val.toFixed(2)}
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

export function RealtimeSignalsSection({
  effectiveRank,
}: {
  effectiveRank: number;
}) {
  const { user } = useAuth();
  const canViewSignals = Boolean(user) && effectiveRank >= LEVEL_RANK.verified;
  const canUsePush = Boolean(user) && effectiveRank >= LEVEL_RANK.vip;

  const [items, setItems] = useState<SignalItem[] | null>(null);
  const [barsMap, setBarsMap] = useState<Record<string, OhlcTuple[]>>({});
  const [openCharts, setOpenCharts] = useState<Record<string, boolean>>({});
  const [accountLabel, setAccountLabel] = useState("MT5 Live");
  const [sessionNow, setSessionNow] = useState("");
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMsg, setPushMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !canViewSignals) {
      setItems(null);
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
          items: SignalItem[];
        }>(user, "/api/member/realtime-signals");
        if (!active) return;
        setAccountLabel(res.accountLabel);
        setSessionNow(res.sessionNow);
        setPushEnabled(res.pushEnabled);
        setBarsMap(res.bars ?? {});
        setItems(res.items);
      } catch {
        if (active) setItems([]);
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

  function toggleChart(id: string) {
    setOpenCharts((prev) => ({ ...prev, [id]: !prev[id] }));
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
        <h2>Eksekusi & Radar Sinyal Langsung</h2>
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

          {items === null ? (
            <div className="skeleton" style={{ height: 110, borderRadius: 12, marginTop: 14 }} />
          ) : items.length === 0 ? (
            <div
              style={{
                marginTop: 14,
                padding: 18,
                borderRadius: 12,
                background: "#1C2024",
                fontSize: 13,
                color: "#A5A7A8",
              }}
            >
              Belum ada posisi aktif atau radar sinyal baru yang sedang dieksekusi saat ini.
            </div>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(270px, 1fr))",
                gap: 10,
                marginTop: 14,
              }}
            >
              {items.map((sig) => {
                const isBuy = sig.dir === "BUY";
                const chartShown = Boolean(openCharts[sig.id]);

                return (
                  <div
                    key={sig.id}
                    style={{
                      boxSizing: "border-box",
                      minWidth: 0,
                      background: "#1C2024",
                      border: "1px solid rgba(197, 164, 109, 0.18)",
                      borderRadius: 12,
                      padding: "12px 14px",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                        marginBottom: 8,
                        flexWrap: "wrap",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <b style={{ color: "#F2EFE8", fontSize: 14 }}>{sig.symbol}</b>
                        <span
                          style={{
                            fontSize: 10.5,
                            fontWeight: 700,
                            padding: "2px 7px",
                            borderRadius: 6,
                            background: isBuy
                              ? "rgba(45, 245, 163, 0.14)"
                              : "rgba(255, 90, 115, 0.14)",
                            color: isBuy ? "#2DF5A3" : "#FF5A73",
                          }}
                        >
                          {sig.dir} · {sig.isOpenPosition ? "LIVE" : sig.tf}
                        </span>
                      </div>

                      <span
                        style={{
                          fontSize: 10.5,
                          fontWeight: 700,
                          padding: "2px 8px",
                          borderRadius: 99,
                          background:
                            sig.statusKind === "fresh"
                              ? "rgba(45, 245, 163, 0.16)"
                              : "rgba(197, 164, 109, 0.16)",
                          color: sig.statusKind === "fresh" ? "#2DF5A3" : "#C5A46D",
                        }}
                      >
                        {sig.status}
                      </span>
                    </div>

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                        gap: 6,
                        fontSize: 12,
                      }}
                    >
                      <div>
                        <span style={{ color: "#A5A7A8", display: "block", fontSize: 11 }}>
                          Entry
                        </span>
                        <b style={{ color: "#F2EFE8" }}>{sig.entry || "—"}</b>
                      </div>
                      <div>
                        <span style={{ color: "#A5A7A8", display: "block", fontSize: 11 }}>
                          SL
                        </span>
                        <b style={{ color: "#FF5A73" }}>{sig.sl || "—"}</b>
                      </div>
                      <div>
                        <span style={{ color: "#A5A7A8", display: "block", fontSize: 11 }}>
                          TP
                        </span>
                        <b style={{ color: "#2DF5A3" }}>{sig.tp || "—"}</b>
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
                      }}
                    >
                      <div>
                        {sig.profitUsd !== null ? (
                          <span>
                            {sig.volume ? `${sig.volume.toFixed(2)} lot · ` : ""}
                            <b style={{ color: sig.profitUsd >= 0 ? "#2DF5A3" : "#FF5A73" }}>
                              {sig.profitUsd >= 0 ? "+" : "-"}${Math.abs(sig.profitUsd).toFixed(2)}
                            </b>
                          </span>
                        ) : (
                          <span>Radar Setup EA</span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleChart(sig.id)}
                        style={{
                          padding: "4px 9px",
                          borderRadius: 7,
                          fontSize: 11,
                          fontWeight: 600,
                          cursor: "pointer",
                          border: "1px solid rgba(197, 164, 109, 0.35)",
                          background: chartShown
                            ? "rgba(197, 164, 109, 0.18)"
                            : "rgba(255,255,255,0.04)",
                          color: "#C5A46D",
                        }}
                      >
                        {chartShown
                          ? "Sembunyikan Chart"
                          : sig.isOpenPosition
                            ? "Live Chart (M1)"
                            : "Tampilkan Chart"}
                      </button>
                    </div>

                    {chartShown && (
                      <SignalOhlcMiniChart
                        barsMap={barsMap}
                        defaultTf="M1"
                        entry={sig.entry}
                        sl={sig.sl}
                        tp={sig.tp}
                        openTimeSec={sig.timeSec}
                        dir={sig.dir}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
