"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";
import { Icon, LevelBadge } from "@/components/Icon";
import { LEVEL_RANK, type LevelKey } from "@/lib/brand";

type RequestStatus = "loading" | "none" | "pending" | "approved" | "rejected";

export function VipIndicatorPanel({
  userLevel,
  userEmail,
}: {
  userLevel: LevelKey;
  userEmail?: string | null;
}) {
  const { user } = useAuth();
  const isVip = Boolean(user) && LEVEL_RANK[userLevel] >= LEVEL_RANK.vip;

  const [status, setStatus] = useState<RequestStatus>("loading");
  const [tvUsername, setTvUsername] = useState("");
  const [reviewReason, setReviewReason] = useState("");
  const [scriptUrl, setScriptUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !isVip) return;
    let active = true;

    apiFetch<{
      status: Exclude<RequestStatus, "loading">;
      tvUsername: string;
      reviewReason: string;
      scriptUrl: string | null;
    }>(user, "/api/member/vip-indicator")
      .then((res) => {
        if (!active) return;
        setStatus(res.status);
        setTvUsername(res.tvUsername || "");
        setReviewReason(res.reviewReason || "");
        setScriptUrl(res.scriptUrl);
      })
      .catch(() => {
        if (active) setStatus("none");
      });

    return () => {
      active = false;
    };
  }, [user, isVip]);

  async function handleRequestAccess(e: React.FormEvent) {
    e.preventDefault();
    const clean = tvUsername.trim();
    if (!clean || !user || !isVip || saving) return;

    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{
        status: "pending";
        tvUsername: string;
        scriptUrl: string | null;
      }>(user, "/api/member/vip-indicator", {
        method: "POST",
        body: JSON.stringify({ tvUsername: clean }),
      });
      setTvUsername(res.tvUsername);
      setStatus(res.status);
      setReviewReason("");
      setScriptUrl(res.scriptUrl);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  if (!isVip) {
    return (
      <div
        style={{
          boxSizing: "border-box",
          width: "100%",
          padding: 20,
          borderRadius: 16,
          background: "rgba(197, 164, 109, 0.08)",
          border: "1px solid rgba(197, 164, 109, 0.25)",
        }}
      >
        <b style={{ color: "#F2EFE8", display: "block", marginBottom: 4 }}>
          Khusus Member Level VIP
        </b>
        <p style={{ margin: "0 0 12px", fontSize: 13, color: "#A5A7A8" }}>
          Upgrade akun Anda ke level VIP untuk membuka izin akses script invite-only ini
          di akun TradingView pribadi Anda.
        </p>
        <Link href="/member" className="btn btn-outline">
          Cara Naik ke VIP
        </Link>
      </div>
    );
  }

  return (
    <div
      style={{
        boxSizing: "border-box",
        width: "100%",
        maxWidth: "100%",
        minWidth: 0,
        background: "linear-gradient(180deg, #16191D 0%, #101214 100%)",
        border: "1px solid rgba(197, 164, 109, 0.28)",
        borderRadius: 18,
        padding: 20,
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          paddingBottom: 14,
          borderBottom: "1px solid rgba(255,255,255,0.08)",
        }}
      >
        <div style={{ minWidth: 0, flex: "1 1 240px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <LevelBadge level="vip" size={16} />
            <span style={{ fontSize: 12, color: "#C5A46D", fontWeight: 600 }}>
              TradingView Exclusive Script
            </span>
          </div>
          <h2 style={{ margin: "6px 0 4px", fontSize: 19, color: "#F2EFE8" }}>
            Golden Zone Confluence [SMC · OTE · FVG]
          </h2>
          <p style={{ margin: 0, fontSize: 13, color: "#A5A7A8" }}>
            Deteksi otomatis struktur SMC, zona Optimal Trade Entry (OTE), dan Fair Value
            Gap (FVG) langsung di chart TradingView.
          </p>
        </div>

        {status === "approved" && scriptUrl ? (
          <a
            href={scriptUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-primary"
            style={{ flexShrink: 0 }}
          >
            Buka di TradingView <Icon name="arrow-right" size={16} />
          </a>
        ) : (
          <span
            style={{
              flexShrink: 0,
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "8px 12px",
              borderRadius: 10,
              fontSize: 12,
              fontWeight: 600,
              background: "rgba(197, 164, 109, 0.12)",
              border: "1px solid rgba(197, 164, 109, 0.28)",
              color: "#C5A46D",
            }}
          >
            <Icon name="lock" size={14} />
            {status === "pending" ? "Menunggu Persetujuan" : "Link Terkunci"}
          </span>
        )}
      </div>

      {status === "loading" ? (
        <div className="skeleton" style={{ height: 56, borderRadius: 10, marginTop: 16 }} />
      ) : (
        <div style={{ marginTop: 16 }}>
          {status === "approved" && (
            <div
              style={{
                marginBottom: 14,
                padding: "12px 14px",
                borderRadius: 10,
                background: "rgba(45, 245, 163, 0.1)",
                border: "1px solid rgba(45, 245, 163, 0.28)",
                fontSize: 12.5,
                color: "#2DF5A3",
              }}
            >
              Akses aktif untuk username TradingView <b>{tvUsername}</b>. Klik{" "}
              <b>Buka di TradingView</b> di atas, lalu buka tab <i>Invite-only scripts</i>.
            </div>
          )}

          {status === "pending" && (
            <div
              style={{
                marginBottom: 14,
                padding: "12px 14px",
                borderRadius: 10,
                background: "rgba(197, 164, 109, 0.1)",
                border: "1px solid rgba(197, 164, 109, 0.28)",
                fontSize: 12.5,
                color: "#F2EFE8",
              }}
            >
              Permintaan aktivasi untuk username <b>{tvUsername}</b>{" "}
              {userEmail ? `(${userEmail})` : ""} sedang menunggu review admin. Link
              indikator akan terbuka otomatis setelah disetujui.
            </div>
          )}

          {status === "rejected" && (
            <div
              style={{
                marginBottom: 14,
                padding: "12px 14px",
                borderRadius: 10,
                background: "rgba(255, 90, 115, 0.1)",
                border: "1px solid rgba(255, 90, 115, 0.28)",
                fontSize: 12.5,
                color: "#FF5A73",
              }}
            >
              Pengajuan sebelumnya untuk username <b>{tvUsername}</b> ditolak
              {reviewReason ? `: ${reviewReason}` : "."} Silakan perbaiki username
              TradingView Anda dan ajukan ulang.
            </div>
          )}

          <form
            onSubmit={handleRequestAccess}
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 10,
              alignItems: "center",
            }}
          >
            <input
              type="text"
              required
              disabled={saving}
              value={tvUsername}
              onChange={(e) => {
                setTvUsername(e.target.value);
                setErrorMsg(null);
              }}
              placeholder="Masukkan username TradingView Anda"
              style={{
                flex: "1 1 220px",
                minWidth: 0,
                padding: "10px 14px",
                borderRadius: 10,
                border: "1px solid rgba(255,255,255,0.14)",
                background: "#1C2024",
                color: "#F2EFE8",
                fontSize: 13,
              }}
            />
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving
                ? "Mengirim..."
                : status === "none"
                  ? "Ajukan Aktivasi Script"
                  : "Perbarui & Ajukan Ulang"}
            </button>
          </form>

          {errorMsg && (
            <p style={{ marginTop: 10, fontSize: 12.5, color: "#FF5A73" }}>
              {errorMsg}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
