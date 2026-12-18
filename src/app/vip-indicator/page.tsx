"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";
import { Icon, LevelBadge } from "@/components/Icon";
import { LEVEL_RANK, levelInfo, type LevelKey } from "@/lib/brand";
import { getViewAs, type ViewAs } from "@/lib/viewas";
import { VipIndicatorPanel } from "@/components/VipIndicatorPanel";

export default function VipIndicatorPage() {
  const { user, loading, login } = useAuth();
  const [level, setLevel] = useState<LevelKey>("member");
  const [isAdmin, setIsAdmin] = useState(false);
  const [viewAs, setViewAs] = useState<ViewAs>("");
  const [checkingRole, setCheckingRole] = useState(false);
  const [minLevel, setMinLevel] = useState<LevelKey>("vip");

  useEffect(() => {
    setViewAs(getViewAs());
  }, []);

  useEffect(() => {
    if (!user) {
      setLevel("member");
      setIsAdmin(false);
      return;
    }
    setCheckingRole(true);
    apiFetch<{ level: LevelKey; isAdmin: boolean; minLevels: Record<string, LevelKey> }>(user, "/api/member/tool-access")
      .then((m) => {
        setLevel(m.level);
        setIsAdmin(m.isAdmin);
        setMinLevel(m.minLevels["golden-zone-vip"] ?? "vip");
      })
      .catch(() => {})
      .finally(() => setCheckingRole(false));
  }, [user]);

  const effectiveLevel: LevelKey = isAdmin
    ? viewAs || "vip"
    : level;
  const hasVipAccess =
    Boolean(user) && LEVEL_RANK[effectiveLevel] >= LEVEL_RANK[minLevel];

  return (
    <main
      className="gb-page gb-vip-tool"
      style={{
        boxSizing: "border-box",
        width: "100%",
        maxWidth: 1180,
        margin: "0 auto",
        padding: "20px clamp(12px,2vw,24px)",
        minWidth: 0,
      }}
    >
      <div style={{ marginBottom: 16 }}>
        <Link href="/terminal" className="btn btn-outline">
          ← Kembali ke Terminal
        </Link>
      </div>

      {isAdmin && viewAs && (
        <div className="gb-alert" style={{ marginBottom: 16 }}>
          <Icon name="info" size={18} />
          <span>
            Mode pratinjau: Anda melihat halaman ini sebagai{" "}
            <b>{levelInfo(viewAs).name}</b>.
          </span>
        </div>
      )}

      {loading || checkingRole ? (
        <div className="skeleton" style={{ height: 220, borderRadius: 18 }} />
      ) : !user ? (
        <div className="gb-empty gb-empty-lg">
          <Icon name="lock" size={28} />
          <h2>Masuk untuk mengakses alat VIP</h2>
          <p>
            Indikator eksklusif TradingView hanya dapat diakses oleh member
            terverifikasi level VIP.
          </p>
          <button className="btn btn-primary btn-lg" onClick={login}>
            Masuk dengan Google
          </button>
        </div>
      ) : !hasVipAccess ? (
        <div
          style={{
            boxSizing: "border-box",
            width: "100%",
            background: "linear-gradient(180deg, #16191D 0%, #101214 100%)",
            border: "1px solid rgba(197, 164, 109, 0.28)",
            borderRadius: 18,
            padding: 24,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
            <Icon name="lock" size={20} />
            <LevelBadge level={minLevel} size={15} />
          </div>
          <h2 style={{ margin: "0 0 8px", fontSize: 20, color: "#F2EFE8" }}>
            Akses Terkunci — Level {levelInfo(minLevel).name}
          </h2>
          <p style={{ margin: "0 0 16px", fontSize: 13.5, color: "#A5A7A8", lineHeight: 1.6 }}>
            Level akun Anda saat ini adalah <b>{levelInfo(effectiveLevel).name}</b>.
            Tautan dan aktivasi indikator <b>Golden Zone Confluence [SMC · OTE · FVG]</b>{" "}
            hanya terbuka mulai level {levelInfo(minLevel).name}.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <Link href="/member" className="btn btn-primary">
              Lihat syarat peningkatan level
            </Link>
            <Link href="/partner" className="btn btn-outline">
              Buka Akun Partner
            </Link>
          </div>
        </div>
      ) : (
        <VipIndicatorPanel userLevel={effectiveLevel} userEmail={user.email} />
      )}
      <style jsx global>{`
        .gb-vip-tool{color:#e7edf6}
        .gb-vip-tool>.gb-vip-nav{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
        .gb-vip-tool .btn{min-height:36px;border-radius:8px;font-size:11px;font-weight:650}
        .gb-vip-tool .gb-empty-lg{border:1px solid rgba(148,163,184,.16);border-radius:14px;background:linear-gradient(145deg,#142033,#0d1725);padding:clamp(22px,4vw,42px)}
        .gb-vip-tool h2{letter-spacing:-.02em}
        @media(max-width:640px){
          .gb-vip-tool{padding-top:14px!important}
          .gb-vip-tool .gb-empty-lg{padding:22px 16px}
          .gb-vip-tool .btn{width:100%;justify-content:center}
        }
      `}</style>
    </main>
  );
}
