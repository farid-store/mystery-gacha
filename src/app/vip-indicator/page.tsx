"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";
import type { LevelKey } from "@/lib/brand";
import { VipIndicatorPanel } from "@/components/VipIndicatorPanel";

export default function VipIndicatorPage() {
  const { user, loading } = useAuth();
  const [level, setLevel] = useState<LevelKey>("member");
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (!user) return;
    apiFetch<{ level: LevelKey; isAdmin: boolean }>(user, "/api/member/me")
      .then((m) => {
        setLevel(m.level);
        setIsAdmin(m.isAdmin);
      })
      .catch(() => {});
  }, [user]);

  const effectiveLevel: LevelKey = isAdmin ? "vip" : level;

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
          ← Kembali ke Terminal
        </Link>
      </div>

      {loading ? (
        <div className="skeleton" style={{ height: 220, borderRadius: 18 }} />
      ) : (
        <VipIndicatorPanel userLevel={effectiveLevel} userEmail={user?.email} />
      )}
    </main>
  );
}
