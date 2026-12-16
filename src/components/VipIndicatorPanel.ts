"use client";

import { useState } from "react";
import Link from "next/link";
import { Icon, LevelBadge } from "@/components/Icon";
import { LEVEL_RANK, type UserLevel } from "@/lib/brand";

const TV_SCRIPT_URL =
  "https://www.tradingview.com/script/wBNwPPdk-Golden-Zone-Confluence-SMC-OTE-FVG/";

export function VipIndicatorPanel({
  userLevel,
  userEmail,
}: {
  userLevel: UserLevel;
  userEmail?: string | null;
}) {
  const isVip = LEVEL_RANK[userLevel] >= LEVEL_RANK.vip;
  const [tvUsername, setTvUsername] = useState("");
  const [submitted, setSubmitted] = useState(false);

  function handleRequestAccess(e: React.FormEvent) {
    e.preventDefault();
    if (!tvUsername.trim()) return;
    setSubmitted(true);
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

        <a
          href={TV_SCRIPT_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-primary"
          style={{ flexShrink: 0 }}
        >
          Buka di TradingView <Icon name="arrow-right" size={16} />
        </a>
      </div>

      {!isVip ? (
        <div
          style={{
            marginTop: 16,
            padding: 16,
            borderRadius: 12,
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
          <Link href="/partner" className="btn btn-outline">
            Cara Naik ke VIP
          </Link>
        </div>
      ) : (
        <div style={{ marginTop: 16 }}>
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
              value={tvUsername}
              onChange={(e) => {
                setTvUsername(e.target.value);
                setSubmitted(false);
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
            <button type="submit" className="btn btn-primary">
              Ajukan Aktivasi Script
            </button>
          </form>

          {submitted && (
            <p style={{ marginTop: 10, fontSize: 12.5, color: "#2DF5A3" }}>
              Permintaan aktivasi untuk username <b>{tvUsername}</b>{" "}
              {userEmail ? `(${userEmail})` : ""} dicatat. Buka link TradingView di atas lalu
              cek tab <i>Invite-only scripts</i> setelah di-approve admin.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
