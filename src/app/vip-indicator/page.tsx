"use client";

import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";
import { Icon } from "@/components/Icon";
import { VipIndicatorPanel } from "@/components/VipIndicatorPanel";

export default function VipIndicatorPage() {
  const { user, loading } = useAuth();

  const rawLevel = (user as { level?: unknown } | null)?.level;
  const userLevel =
    rawLevel === "vip" || rawLevel === "verified" || rawLevel === "member"
      ? rawLevel
      : "member";

  return (
    <main
      className="gb-page"
      style={{
        boxSizing: "border-box",
        width: "100%",
        maxWidth: 980,
        margin: "0 auto",
        padding: "24px 16px",
        minWidth: 0,
      }}
    >
      <div style={{ marginBottom: 16 }}>
        <Link href="/terminal" className="btn btn-outline">
          <Icon name="arrow-left" size={15} /> Kembali ke Terminal
        </Link>
      </div>

      {loading ? (
        <div className="skeleton" style={{ height: 220, borderRadius: 18 }} />
      ) : (
        <VipIndicatorPanel userLevel={userLevel} userEmail={user?.email} />
      )}
    </main>
  );
}
