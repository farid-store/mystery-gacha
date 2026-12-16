"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";
import { Icon, LevelBadge } from "@/components/Icon";
import { LEVEL_RANK, type LevelKey } from "@/lib/brand";

type RequestStatus = "loading" | "none" | "pending" | "approved" | "rejected";

const PREVIEW_IMG_SRC = "/images/golden-zone-confluence-preview.png";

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
  const [imgError, setImgError] = useState(false);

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

      {/* Kolom Preview Visual Indikator */}
      <div
        style={{
          marginTop: 16,
          borderRadius: 14,
          overflow: "hidden",
          border: "1px solid rgba(197, 164, 109, 0.22)",
          background: "#1C2024",
        }}
      >
        <div
          style={{
            padding: "10px 14px",
            borderBottom: "1px solid rgba(255,255,255,0.06)",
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
          <span style={{ fontSize: 11.5, color: "#A5A7A8" }}>
            OTE 0.618–0.705 · Golden Box · Action Label
          </span>
        </div>

        {!imgError ? (
          <img
            src={PREVIEW_IMG_SRC}
            alt="Preview indikator Golden Zone Confluence [SMC · OTE · FVG]"
            onError={() => setImgError(true)}
            style={{
              display: "block",
              width: "100%",
              maxHeight: 380,
              objectFit: "cover",
            }}
          />
        ) : (
          <div style={{ padding: 20, fontSize: 12.5, color: "#A5A7A8" }}>
            Letakkan gambar preview di <code>public/images/golden-zone-confluence-preview.png</code>{" "}
            untuk menampilkan pratinjau visual indikator.
          </div>
        )}
      </div>

      {/* Ringkasan Fungsi Utama */}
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
              border: "1px solid rgba(255,255,255,0.06)",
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

      {/* Kelebihan Indikator */}
      <div
        style={{
          marginTop: 14,
          background: "#1C2024",
          border: "1px solid rgba(255,255,255,0.06)",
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

      {/* Form Aktivasi Username TradingView */}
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
              placeholder="Masukkan username TradingView Anda (tanpa spasi)"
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
