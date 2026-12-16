"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";
import { requestVipFcmToken } from "@/lib/firebase/client";
import { Icon, LevelBadge } from "@/components/Icon";
import { LEVEL_RANK, type LevelKey } from "@/lib/brand";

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
  const [accountLabel, setAccountLabel] = useState("MT5 Live");
  const [sessionNow, setSessionNow] = useState("");
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMsg, setPushMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !canViewSignals) {
      setItems(null);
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
          items: SignalItem[];
        }>(user, "/api/member/realtime-signals");
        if (!active) return;
        setAccountLabel(res.accountLabel);
        setSessionNow(res.sessionNow);
        setPushEnabled(res.pushEnabled);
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
          {/* Header Status & Tombol Push VIP */}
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

          {/* Daftar Sinyal */}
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
                gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                gap: 10,
                marginTop: 14,
              }}
            >
              {items.map((sig) => {
                const isBuy = sig.dir === "BUY";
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
                          {sig.dir} · {sig.tf}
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

                    {sig.profitUsd !== null && (
                      <div
                        style={{
                          marginTop: 8,
                          paddingTop: 8,
                          borderTop: "1px solid rgba(255,255,255,0.06)",
                          display: "flex",
                          justifyContent: "space-between",
                          fontSize: 11.5,
                          color: "#A5A7A8",
                        }}
                      >
                        <span>{sig.volume ? `${sig.volume.toFixed(2)} lot` : "Posisi Aktif"}</span>
                        <b style={{ color: sig.profitUsd >= 0 ? "#2DF5A3" : "#FF5A73" }}>
                          {sig.profitUsd >= 0 ? "+" : "-"}${Math.abs(sig.profitUsd).toFixed(2)}
                        </b>
                      </div>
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
