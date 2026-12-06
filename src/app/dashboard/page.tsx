"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";

type Me = { uid: string; email: string | null; isAdmin: boolean };

const modules = [
  "Overview Analytics", "Gacha Packages", "Reward Pools", "Rewards & Inventory",
  "Challenge Builder", "Review Queue", "Events & Giveaways",
  "Notification Composer", "Users & Roles", "Claims", "Audit Logs", "Settings",
];

export default function DashboardPage() {
  const { user, loading } = useAuth();
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const token = await user.getIdToken();
        const res = await fetch("/api/me", { headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok) throw new Error(`Server membalas ${res.status}`);
        setMe(await res.json());
      } catch (e) {
        setError((e as Error).message);
      }
    })();
  }, [user]);

  if (loading) return <p className="muted">Memuat...</p>;
  if (!user) return <p className="muted">Silakan masuk terlebih dahulu.</p>;
  if (error) return <p className="muted">Error: {error}</p>;
  if (!me) return <p className="muted">Memeriksa akses...</p>;

  if (!me.isAdmin) {
    return (
      <div className="card">
        <h3>Akses ditolak</h3>
        <p>Akun {me.email} bukan admin.</p>
      </div>
    );
  }

  return (
    <div className="stack">
      <h1>Admin Dashboard</h1>
      <p className="muted">Masuk sebagai {me.email}</p>
      <div className="grid">
        {modules.map((m) => (
          <div className="card" key={m}>
            <span className="badge">Segera</span>
            <h3>{m}</h3>
          </div>
        ))}
      </div>
    </div>
  );
}
