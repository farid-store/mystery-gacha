"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";
import { Icon, LevelBadge } from "@/components/Icon";
import { LEVEL_RANK, type LevelKey } from "@/lib/brand";

type RequestStatus = "loading" | "none" | "pending" | "approved" | "rejected";

const CORE_FUNCTIONS = [
  {
    title: "CISD & Liquidity Sweep",
    desc: "Mendeteksi sapuan likuiditas (BSL/SSL) dan perubahan struktur CISD dengan filter noise & konfirmasi H1/MTF.",
  },
  {
    title: "OTE Fibonacci & Golden Box",
    desc: "Memetakan zona OTE (0.618–0.705), level 0.50, area counter 0.236, FVG, dan Golden Box saat OTE + FVG bertumpuk.",
  },
  {
    title: "Checklist Dashboard & Alert",
    desc: "Menampilkan checklist konfluensi 5 poin, panduan aksi real-time di chart, serta 10 alert siap pakai.",
  },
];

const ADVANTAGES = [
  "Mengurangi sinyal palsu lewat filter noise, status mitigasi FVG/OTE, dan anti-tumpuk label antara CISD & Swing Tracker.",
  "Mempercepat pembacaan konteks entry dengan tabel checklist konfluensi dan penanda Golden Box di chart.",
  "Mendukung alur kerja terstruktur dari identifikasi likuiditas, retest zona OTE/FVG, hingga alert otomatis.",
];

const PREVIEW_CANDLES = [
  { x: 96, o: 162, c: 108, h: 102, l: 170, bull: true },
  { x: 116, o: 110, c: 204, h: 106, l: 214, bull: false },
  { x: 136, o: 204, c: 314, h: 200, l: 326, bull: false },
  { x: 156, o: 314, c: 260, h: 254, l: 320, bull: true },
  { x: 176, o: 260, c: 302, h: 256, l: 312, bull: false },
  { x: 196, o: 302, c: 244, h: 238, l: 308, bull: true },
  { x: 216, o: 244, c: 228, h: 222, l: 250, bull: true },
  { x: 236, o: 228, c: 248, h: 224, l: 256, bull: false },
  { x: 256, o: 248, c: 238, h: 232, l: 254, bull: true },
  { x: 276, o: 238, c: 252, h: 234, l: 262, bull: false },
  { x: 296, o: 252, c: 244, h: 238, l: 258, bull: true },
  { x: 316, o: 244, c: 184, h: 178, l: 250, bull: true },
  { x: 336, o: 184, c: 248, h: 180, l: 258, bull: false },
  { x: 356, o: 248, c: 266, h: 242, l: 274, bull: false },
  { x: 376, o: 266, c: 288, h: 260, l: 296, bull: false },
  { x: 396, o: 288, c: 322, h: 282, l: 330, bull: false },
  { x: 416, o: 322, c: 356, h: 316, l: 364, bull: false },
  { x: 436, o: 356, c: 374, h: 350, l: 382, bull: false },
  { x: 456, o: 374, c: 378, h: 370, l: 388, bull: false },
  { x: 476, o: 378, c: 472, h: 374, l: 482, bull: false },
  { x: 496, o: 472, c: 494, h: 468, l: 504, bull: false },
  { x: 516, o: 494, c: 448, h: 442, l: 500, bull: true },
  { x: 536, o: 448, c: 428, h: 422, l: 436, bull: true },
  { x: 556, o: 428, c: 412, h: 406, l: 418, bull: true },
  { x: 576, o: 412, c: 338, h: 332, l: 418, bull: true },
];

const PRICE_TICKS = [
  { y: 74, label: "2435.00" },
  { y: 136, label: "2425.00" },
  { y: 198, label: "2415.00" },
  { y: 260, label: "2405.00" },
  { y: 322, label: "2395.00" },
  { y: 384, label: "2385.00" },
  { y: 446, label: "2375.00" },
  { y: 508, label: "2365.00" },
];

const CHECKLIST_ROWS = [
  { name: "1. Trend H1", status: "BULLISH", color: "#2DD4BF" },
  { name: "2. Liq Sweep", status: "PENDING", color: "#C5A46D" },
  { name: "3. CISD Struct", status: "BEARISH", color: "#F2EFE8" },
  { name: "4. FVG Mitig", status: "UNMITIGATED", color: "#2DD4BF" },
  { name: "5. Price in OTE", status: "WAITING", color: "#60A5FA" },
];

function IndicatorSvgPreview() {
  return (
    <div
      style={{
        marginTop: 16,
        borderRadius: 14,
        overflow: "hidden",
        border: "1px solid rgba(197, 164, 109, 0.28)",
        background: "#101214",
      }}
    >
      <div
        style={{
          padding: "10px 14px",
          borderBottom: "1px solid rgba(242, 239, 232, 0.08)",
          background: "#1C2024",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        <span style={{ fontSize: 12, fontWeight: 600, color: "#F2EFE8" }}>
          Preview Tampilan Chart & Confluence Checklist
        </span>
        <span style={{ fontSize: 11.5, color: "#C5A46D" }}>
          OTE 0.618–0.705 · Golden Box · Action Label
        </span>
      </div>

      <svg
        viewBox="0 0 1120 560"
        width="100%"
        role="img"
        aria-label="Preview indikator Golden Zone Confluence [SMC · OTE · FVG]"
        style={{ display: "block", width: "100%", height: "auto", background: "#101214" }}
      >
        {/* Chart Plot Frame */}
        <rect
          x="24"
          y="20"
          width="796"
          height="516"
          rx="10"
          fill="#16191D"
          stroke="#2A2F35"
        />

        {/* Grid Lines */}
        {[140, 260, 380, 500, 620, 740].map((gx) => (
          <line
            key={`gx-${gx}`}
            x1={gx}
            y1="21"
            x2={gx}
            y2="535"
            stroke="#22272C"
            strokeWidth="1"
          />
        ))}
        {[80, 140, 200, 260, 320, 380, 440, 500].map((gy) => (
          <line
            key={`gy-${gy}`}
            x1="25"
            y1={gy}
            x2="819"
            y2={gy}
            stroke="#22272C"
            strokeWidth="1"
          />
        ))}

        {/* Top Indicator Pill */}
        <rect
          x="40"
          y="34"
          width="368"
          height="26"
          rx="6"
          fill="#1C2024"
          stroke="#C5A46D"
          strokeWidth="1"
        />
        <text x="52" y="51" fill="#F2EFE8" fontSize="12" fontFamily="sans-serif">
          CISD + OTE Confluence [v3.2] · XAUUSD · 15m
        </text>

        {/* BSL Swept Line */}
        <line
          x1="100"
          y1="104"
          x2="620"
          y2="104"
          stroke="#A5A7A8"
          strokeWidth="1"
          strokeDasharray="4 4"
        />
        <text x="155" y="92" fill="#2DD4BF" fontSize="12" fontWeight="600" fontFamily="sans-serif">
          BSL Swept
        </text>

        {/* FVG & OTE Zones */}
        <rect
          x="325"
          y="198"
          width="335"
          height="38"
          fill="rgba(217, 70, 239, 0.16)"
          stroke="#D946EF"
          strokeWidth="1"
        />
        <text x="505" y="221" fill="#F0ABFC" fontSize="11.5" fontFamily="sans-serif">
          FVG Zone
        </text>

        <rect
          x="325"
          y="236"
          width="335"
          height="48"
          fill="rgba(197, 164, 109, 0.16)"
          stroke="#C5A46D"
          strokeWidth="1"
        />
        <text x="505" y="264" fill="#C5A46D" fontSize="11.5" fontFamily="sans-serif">
          OTE Zone (0.618 - 0.705)
        </text>

        {/* Eq 0.50 Line */}
        <line
          x1="325"
          y1="330"
          x2="685"
          y2="330"
          stroke="#FFD700"
          strokeWidth="2"
        />
        <text x="334" y="320" fill="#FFD700" fontSize="11.5" fontWeight="600" fontFamily="sans-serif">
          Eq 0.50
        </text>

        {/* CISD Break Line & SELL NOW Badge */}
        <line
          x1="280"
          y1="252"
          x2="342"
          y2="252"
          stroke="#9333EA"
          strokeWidth="3"
        />
        <rect x="338" y="204" width="84" height="34" rx="5" fill="#9333EA" />
        <text x="346" y="218" fill="#F2EFE8" fontSize="11" fontWeight="700" fontFamily="sans-serif">
          SELL NOW
        </text>
        <text x="346" y="232" fill="#F2EFE8" fontSize="10" fontFamily="sans-serif">
          (FVG Retest)
        </text>

        {/* Candlesticks */}
        {PREVIEW_CANDLES.map((cd) => {
          const color = cd.bull ? "#2DD4BF" : "#F43F5E";
          const top = Math.min(cd.o, cd.c);
          const height = Math.max(4, Math.abs(cd.c - cd.o));
          return (
            <g key={`c-${cd.x}`}>
              <line x1={cd.x} y1={cd.h} x2={cd.x} y2={cd.l} stroke={color} strokeWidth="1.8" />
              <rect x={cd.x - 4.5} y={top} width="9" height={height} fill={color} />
            </g>
          );
        })}

        {/* Floating Action Labels inside Chart */}
        <rect
          x="586"
          y="336"
          width="222"
          height="24"
          rx="5"
          fill="#0E7490"
          stroke="#2DD4BF"
          strokeWidth="1"
        />
        <text x="596" y="352" fill="#F2EFE8" fontSize="11" fontWeight="600" fontFamily="sans-serif">
          Structure Bearish · Menunggu Retest
        </text>

        <rect
          x="686"
          y="416"
          width="122"
          height="24"
          rx="5"
          fill="#1E40AF"
          stroke="#60A5FA"
          strokeWidth="1"
        />
        <text x="696" y="432" fill="#F2EFE8" fontSize="11" fontWeight="600" fontFamily="sans-serif">
          COUNTER BUY : NOW
        </text>

        {/* Price Axis Column */}
        {PRICE_TICKS.map((pt) => (
          <text
            key={`pt-${pt.label}`}
            x="834"
            y={pt.y}
            fill="#A5A7A8"
            fontSize="11.5"
            fontFamily="monospace"
          >
            {pt.label}
          </text>
        ))}

        {/* Confluence Checklist Panel (Right) */}
        <rect
          x="906"
          y="20"
          width="190"
          height="218"
          rx="10"
          fill="#1C2024"
          stroke="#C5A46D"
          strokeWidth="1"
        />
        <text x="918" y="40" fill="#C5A46D" fontSize="11.5" fontWeight="700" fontFamily="sans-serif">
          CHECKLIST
        </text>
        <text x="1044" y="40" fill="#C5A46D" fontSize="11.5" fontWeight="700" fontFamily="sans-serif">
          STATUS
        </text>
        <line x1="916" y1="48" x2="1086" y2="48" stroke="#2D3238" strokeWidth="1" />

        {CHECKLIST_ROWS.map((row, i) => {
          const ry = 68 + i * 24;
          return (
            <g key={`r-${row.name}`}>
              <text x="918" y={ry} fill="#F2EFE8" fontSize="11" fontFamily="sans-serif">
                {row.name}
              </text>
              <text
                x="1084"
                y={ry}
                textAnchor="end"
                fill={row.color}
                fontSize="10.5"
                fontWeight="600"
                fontFamily="sans-serif"
              >
                {row.status}
              </text>
            </g>
          );
        })}

        <rect
          x="916"
          y="194"
          width="170"
          height="30"
          rx="6"
          fill="#2C2516"
          stroke="#C5A46D"
          strokeWidth="1"
        />
        <text x="924" y="213" fill="#C5A46D" fontSize="10.5" fontWeight="700" fontFamily="sans-serif">
          ACTION
        </text>
        <text
          x="1078"
          y="213"
          textAnchor="end"
          fill="#F2EFE8"
          fontSize="10.5"
          fontWeight="600"
          fontFamily="sans-serif"
        >
          MENUNGGU RETEST
        </text>

        {/* Bottom Caption */}
        <rect
          x="906"
          y="252"
          width="190"
          height="64"
          rx="10"
          fill="#16191D"
          stroke="#2A2F35"
          strokeWidth="1"
        />
        <text x="918" y="274" fill="#F2EFE8" fontSize="11" fontWeight="600" fontFamily="sans-serif">
          Golden Zone Confluence
        </text>
        <text x="918" y="292" fill="#A5A7A8" fontSize="10.5" fontFamily="sans-serif">
          SMC · OTE · FVG · v3.2
        </text>
      </svg>
    </div>
  );
}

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
    const clean = tvUsername.trim().replace(/^@+/, "");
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
          background: "#1C2024",
          border: "1px solid rgba(197, 164, 109, 0.28)",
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
        background: "linear-gradient(180deg, #1C2024 0%, #101214 100%)",
        border: "1px solid rgba(197, 164, 109, 0.32)",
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
          borderBottom: "1px solid rgba(242, 239, 232, 0.08)",
        }}
      >
        <div style={{ minWidth: 0, flex: "1 1 240px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <LevelBadge level="vip" size={16} />
            <span style={{ fontSize: 12, color: "#C5A46D", fontWeight: 600 }}>
              TradingView Exclusive Script · v3.2
            </span>
          </div>
          <h2 style={{ margin: "6px 0 4px", fontSize: 20, color: "#F2EFE8" }}>
            Golden Zone Confluence [SMC · OTE · FVG]
          </h2>
          <p style={{ margin: 0, fontSize: 13, color: "#A5A7A8", lineHeight: 1.55 }}>
            Kombinasi struktur CISD, sweep likuiditas, zona OTE (0.618–0.705), FVG,
            Golden Box overlap, dan checklist konfluensi langsung di chart TradingView.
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
              background: "#1C2024",
              border: "1px solid rgba(197, 164, 109, 0.35)",
              color: "#C5A46D",
            }}
          >
            <Icon name="lock" size={14} />
            {status === "pending" ? "Menunggu Persetujuan" : "Link Terkunci"}
          </span>
        )}
      </div>

      <IndicatorSvgPreview />

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
          gap: 10,
          marginTop: 16,
        }}
      >
        {CORE_FUNCTIONS.map((item) => (
          <div
            key={item.title}
            style={{
              boxSizing: "border-box",
              minWidth: 0,
              background: "#1C2024",
              border: "1px solid rgba(197, 164, 109, 0.16)",
              borderRadius: 12,
              padding: "12px 14px",
            }}
          >
            <b style={{ fontSize: 13, color: "#C5A46D", display: "block", marginBottom: 4 }}>
              {item.title}
            </b>
            <p style={{ margin: 0, fontSize: 12, color: "#A5A7A8", lineHeight: 1.5 }}>
              {item.desc}
            </p>
          </div>
        ))}
      </div>

      <div
        style={{
          marginTop: 14,
          background: "#1C2024",
          border: "1px solid rgba(197, 164, 109, 0.16)",
          borderRadius: 12,
          padding: "12px 14px",
        }}
      >
        <b style={{ fontSize: 13, color: "#F2EFE8", display: "block", marginBottom: 6 }}>
          Kelebihan Utama
        </b>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: "#A5A7A8", lineHeight: 1.6 }}>
          {ADVANTAGES.map((adv) => (
            <li key={adv}>{adv}</li>
          ))}
        </ul>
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
                background: "#1C2024",
                border: "1px solid rgba(197, 164, 109, 0.32)",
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
              placeholder="Masukkan username TradingView Anda (tanpa spasi)"
              style={{
                flex: "1 1 220px",
                minWidth: 0,
                padding: "10px 14px",
                borderRadius: 10,
                border: "1px solid rgba(242, 239, 232, 0.14)",
                background: "#101214",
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
