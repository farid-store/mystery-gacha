"use client";

import Link from "next/link";
import { useAdmin } from "@/lib/auth/useAdmin";

const live = [
  { title: "Gacha Packages & Pools", text: "Paket, isi pool, peluang, stok, dan kredit.", href: "/dashboard/gacha" },
  { title: "Challenge Builder", text: "Buat dan kelola misi.", href: "/dashboard/challenges" },
  { title: "Review Queue", text: "Setujui atau tolak bukti pengguna.", href: "/dashboard/submissions" },
  { title: "Rewards & Inventory", text: "Hadiah rahasia dan stoknya.", href: "/dashboard/rewards" },
  { title: "Events & Giveaways", text: "Buat, jadwalkan, dan ubah status event.", href: "/dashboard/events" },
  { title: "Notification Composer", text: "Kirim pengumuman ke inbox pengguna.", href: "/dashboard/notifications" },
];

const soon = ["Overview Analytics", "Users & Roles", "Claims", "Audit Logs", "Settings"];

export default function DashboardPage() {
  const a = useAdmin();

  if (a.status === "loading") return <p className="muted">Memeriksa akses...</p>;
  if (a.status === "anon") return <p className="muted">Silakan masuk terlebih dahulu.</p>;
  if (a.status === "error") return <p className="muted">Error: {a.message}</p>;
  if (a.status === "denied")
    return (
      <div className="card">
        <h3>Akses ditolak</h3>
        <p>Akun {a.email} bukan admin.</p>
      </div>
    );

  return (
    <div className="stack">
      <h1>Admin Dashboard</h1>
      <p className="muted">Masuk sebagai {a.email}</p>

      <div className="grid">
        {live.map((m) => (
          <Link href={m.href} className="card card-link" key={m.title}>
            <span className="badge badge-active">Aktif</span>
            <h3>{m.title}</h3>
            <p>{m.text}</p>
          </Link>
        ))}
        {soon.map((m) => (
          <div className="card" key={m}>
            <span className="badge">Segera</span>
            <h3>{m}</h3>
          </div>
        ))}
      </div>
    </div>
  );
}
