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
  { x: 112, o: 188, c: 122, h: 116, l: 198, bull: true },
  { x: 133, o: 124, c: 238, h: 120, l: 252, bull: false },
  { x: 154, o: 238, c: 368, h: 234, l: 382, bull: false },
  { x: 175, o: 368, c: 304, h: 298, l: 378, bull: true },
  { x: 196, o: 304, c: 356, h: 300, l: 368, bull: false },
  { x: 217, o: 356, c: 284, h: 278, l: 362, bull: true },
  { x: 238, o: 284, c: 266, h: 260, l: 292, bull: true },
  { x: 259, o: 266, c: 290, h: 262, l: 300, bull: false },
  { x: 280, o: 290, c: 280, h: 274, l: 296, bull: true },
  { x: 301, o: 280, c: 292, h: 276, l: 304, bull: false },
  { x: 322, o: 292, c: 286, h: 280, l: 300, bull: true },
  { x: 343, o: 286, c: 206, h: 200, l: 292, bull: true },
  { x: 364, o: 206, c: 288, h: 202, l: 300, bull: false },
  { x: 385, o: 288, c: 308, h: 282, l: 318, bull: false },
  { x: 406, o: 308, c: 332, h: 302, l: 342, bull: false },
  { x: 427, o: 332, c: 372, h: 326, l: 382, bull: false },
  { x: 448, o: 372, c: 414, h: 366, l: 424, bull: false },
  { x: 469, o: 414, c: 434, h: 408, l: 444, bull: false },
  { x: 490, o: 434, c: 438, h: 430, l: 452, bull: false },
  { x: 511, o: 438, c: 554, h: 434, l: 566, bull: false },
  { x: 532, o: 554, c: 580, h: 550, l: 590, bull: false },
  { x: 553, o: 580, c: 524, h: 518, l: 586, bull: true },
  { x: 574, o: 524, c: 502, h: 496, l: 530, bull: true },
  { x: 595, o: 502, c: 484, h: 478, l: 490, bull: true },
  { x: 616, o: 484, c: 394, h: 388, l: 492, bull: true },
];

const PRICE_TICKS = [
  { y: 86, label: "2435.00" },
  { y: 158, label: "2425.00" },
  { y: 230, label: "2415.00" },
  { y: 302, label: "2405.00" },
  { y: 374, label: "2395.00" },
  { y: 446, label: "2385.00" },
  { y: 518, label: "2375.00" },
  { y: 590, label: "2365.00" },
];

const CHECKLIST_ROWS = [
  { name: "1. Trend H1", status: "BULLISH", color: "#34D399" },
  { name: "2. Liq Sweep", status: "PENDING", color: "#C5A46D" },
  { name: "3. CISD Struct", status: "BEARISH", color: "#F2EFE8" },
  { name: "4. FVG Mitig", status: "UNMITIGATED", color: "#34D399" },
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
        viewBox="0 0 1280 680"
        width="100%"
        role="img"
        aria-label="Preview indikator Golden Zone Confluence [SMC · OTE · FVG]"
        style={{ display: "block", width: "100%", height: "auto", background: "#101214" }}
      >
        {/* Chart Plot Frame */}
        <rect
          x="32"
          y="24"
          width="1128"
          height="604"
          rx="10"
          fill="#16191D"
          stroke="#2E343B"
        />

        {/* Grid Lines */}
        {[150, 270, 390, 510, 630, 750, 870, 990, 1110].map((gx) => (
          <line
            key={`gx-${gx}`}
            x1={gx}
            y1="25"
            x2={gx}
            y2="627"
            stroke="#22272C"
            strokeWidth="1"
          />
        ))}
        {[82, 154, 226, 298, 370, 442, 514, 586].map((gy) => (
          <line
            key={`gy-${gy}`}
            x1="33"
            y1={gy}
            x2="1159"
            y2={gy}
            stroke="#22272C"
            strokeWidth="1"
          />
        ))}

        {/* Top Indicator Header Pill */}
        <rect
          x="48"
          y="38"
          width="390"
          height="26"
          rx="6"
          fill="#1C2024"
          stroke="#C5A46D"
          strokeWidth="1"
        />
        <text x="60" y="55" fill="#F2EFE8" fontSize="12" fontFamily="sans-serif">
          CISD + OTE Confluence [v3.2] · XAUUSD · 15m
        </text>

        {/* BSL Swept Line & Label */}
        <line
          x1="118"
          y1="122"
          x2="710"
          y2="122"
          stroke="#A5A7A8"
          strokeWidth="1"
          strokeDasharray="4 4"
        />
        <text x="182" y="106" fill="#34D399" fontSize="12" fontWeight="600" fontFamily="sans-serif">
          BSL Swept
        </text>

        {/* Bearish FVG & OTE Zones */}
        <rect
          x="365"
          y="222"
          width="370"
          height="44"
          fill="rgba(217, 70, 239, 0.16)"
          stroke="#D946EF"
          strokeWidth="1"
        />
        <text x="550" y="248" fill="#F0ABFC" fontSize="12" fontFamily="sans-serif">
          Bearish FVG
        </text>

        <rect
          x="365"
          y="266"
          width="370"
          height="56"
          fill="rgba(234, 179, 8, 0.14)"
          stroke="#C5A46D"
          strokeWidth="1"
        />
        <text x="550" y="294" fill="#FFD700" fontSize="12" fontFamily="sans-serif">
          OTE (0.618 - 0.705)
        </text>

        {/* Eq 0.50 Line */}
        <line
          x1="365"
          y1="376"
          x2="785"
          y2="376"
          stroke="#FFD700"
          strokeWidth="2"
        />
        <text x="374" y="362" fill="#FFD700" fontSize="12" fontWeight="600" fontFamily="sans-serif">
          Eq 0.50
        </text>

        {/* CISD Line & SELL NOW (FVG Retest) Badge */}
        <line
          x1="308"
          y1="286"
          x2="382"
          y2="286"
          stroke="#9333EA"
          strokeWidth="3"
        />
        <rect x="376" y="236" width="88" height="38" rx="5" fill="#9333EA" />
        <text x="384" y="252" fill="#F2EFE8" fontSize="11" fontWeight="700" fontFamily="sans-serif">
          SELL NOW
        </text>
        <text x="384" y="267" fill="#F2EFE8" fontSize="10" fontFamily="sans-serif">
          (FVG Retest)
        </text>

        {/* Candlesticks */}
        {PREVIEW_CANDLES.map((cd) => {
          const color = cd.bull ? "#26A69A" : "#EF5350";
          const top = Math.min(cd.o, cd.c);
          const height = Math.max(4, Math.abs(cd.c - cd.o));
          return (
            <g key={`c-${cd.x}`}>
              <line x1={cd.x} y1={cd.h} x2={cd.x} y2={cd.l} stroke={color} strokeWidth="2" />
              <rect x={cd.x - 5} y={top} width="10" height={height} fill={color} />
            </g>
          );
        })}

        {/* Floating Action Labels inside Chart */}
        <rect
          x="636"
          y="388"
          width="274"
          height="24"
          rx="5"
          fill="#0E7490"
          stroke="#22D3EE"
          strokeWidth="1"
        />
        <text x="646" y="404" fill="#F2EFE8" fontSize="11" fontWeight="600" fontFamily="sans-serif">
          Structure Bearish · Menunggu Retest
        </text>

        <rect
          x="786"
          y="476"
          width="124"
          height="24"
          rx="5"
          fill="#1E40AF"
          stroke="#60A5FA"
          strokeWidth="1"
        />
        <text x="796" y="492" fill="#F2EFE8" fontSize="11" fontWeight="600" fontFamily="sans-serif">
          COUNTER BUY : NOW
        </text>

        {/* Top-Right Confluence Checklist Inside Chart (matching screenshot position) */}
        <rect
          x="924"
          y="38"
          width="222"
          height="214"
          rx="8"
          fill="#1C2024"
          stroke="#C5A46D"
          strokeWidth="1"
        />
        <text x="936" y="58" fill="#C5A46D" fontSize="11.5" fontWeight="700" fontFamily="sans-serif">
          CHECKLIST
        </text>
        <text x="1088" y="58" fill="#C5A46D" fontSize="11.5" fontWeight="700" fontFamily="sans-serif">
          STATUS
        </text>
        <line x1="934" y1="67" x2="1136" y2="67" stroke="#2D3238" strokeWidth="1" />

        {CHECKLIST_ROWS.map((row, i) => {
          const ry = 88 + i * 26;
          return (
            <g key={`r-${row.name}`}>
              <text x="936" y={ry} fill="#F2EFE8" fontSize="11" fontFamily="sans-serif">
                {row.name}
              </text>
              <text
                x="1134"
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
          x="934"
          y="210"
          width="202"
          height="30"
          rx="6"
          fill="#2C2516"
          stroke="#C5A46D"
          strokeWidth="1"
        />
        <text x="942" y="229" fill="#C5A46D" fontSize="10.5" fontWeight="700" fontFamily="sans-serif">
          ACTION
        </text>
        <text
          x="1128"
          y="229"
          textAnchor="end"
          fill="#F2EFE8"
          fontSize="10.5"
          fontWeight="600"
          fontFamily="sans-serif"
        >
          MENUNGGU RETEST
        </text>

        {/* Right Price Axis Column */}
        {PRICE_TICKS.map((pt) => (
          <text
            key={`pt-${pt.label}`}
            x="1174"
            y={pt.y}
            fill="#A5A7A8"
            fontSize="12"
            fontFamily="monospace"
          >
            {pt.label}
          </text>
        ))}

        {/* Bottom Time Axis */}
        {["04:00", "05:00", "06:00", "07:00", "08:00", "09:00"].map((tm, idx) => (
          <text
            key={`tm-${tm}`}
            x={104 + idx * 145}
            y="650"
            fill="#A5A7A8"
            fontSize="11.5"
            fontFamily="sans-serif"
          >
            {tm}
          </text>
        ))}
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
