"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/lib/auth/useAdmin";
import { apiFetch } from "@/lib/api";

type Stats = {
  users: number;
  pulls: number;
  pending: number;
  activeChallenges: number;
  activePackages: number;
  activeEvents: number;
  claims: number;
};

const TILES = [
  { href: "/dashboard/members", icon: "👥", title: "Member", text: "Cari member, ubah level, masa berlaku" },
  { href: "/dashboard/ib", icon: "🤝", title: "IB & Partner", text: "Verifikasi akun broker, link partner" },
  { href: "/dashboard/gacha", icon: "🎁", title: "Paket Gacha", text: "Buat paket, isi kartu, atur peluang" },
  { href: "/dashboard/redemptions", icon: "🔁", title: "Penukaran Kartu", text: "Kartu → hadiah, bonus set" },
  { href: "/dashboard/rewards", icon: "🔐", title: "Hadiah Rahasia", text: "Kode, link, gambar/barcode, kredit" },
  { href: "/dashboard/promos", icon: "🎟️", title: "Kode Promo", text: "Kode kredit gratis" },
  { href: "/dashboard/challenges", icon: "🎯", title: "Misi", text: "Buat misi dan tugas" },
  { href: "/dashboard/submissions", icon: "✅", title: "Review Bukti", text: "Setujui atau tolak bukti misi dan PDF Advance" },
  { href: "/dashboard/pdf", icon: "📚", title: "PDF Module", text: "Unggah dan kelola materi Starter & Advance" },
  { href: "/dashboard/partner-banner", icon: "🖼️", title: "Banner Partner", text: "Atur gambar iklan dan link affiliate homepage" },
  { href: "/dashboard/events", icon: "🎉", title: "Event", text: "Event dan giveaway" },
  { href: "/dashboard/notifications", icon: "📣", title: "Pengumuman", text: "Kirim ke inbox pengguna" },
];

export default function DashboardPage() {
  const a = useAdmin();
  const [stats, setStats] = useState<Stats | null>(null);
  const [ibPending, setIbPending] = useState(0);
  const user = a.status === "admin" ? a.user : null;

  useEffect(() => {
    if (!user) return;
    apiFetch<Stats>(user, "/api/admin/stats").then(setStats).catch(() => {});
    apiFetch<{ pending: unknown[] }>(user, "/api/admin/ib")
      .then((d) => setIbPending(d.pending.length))
      .catch(() => {});
  }, [user]);

  if (a.status === "loading") return <div className="skeleton" style={{ height: 300 }} />;
  if (a.status === "anon") return <p className="muted">Silakan masuk terlebih dahulu.</p>;
  if (a.status === "error") return <p className="muted">Error: {a.message}</p>;
  if (a.status === "denied")
    return (
      <div className="card">
        <h3>Akses ditolak</h3>
        <p>Akun {a.email} bukan admin.</p>
      </div>
    );

  const items: [string, number | undefined][] = [
    ["Pengguna", stats?.users],
    ["Paket dibuka", stats?.pulls],
    ["Misi aktif", stats?.activeChallenges],
    ["Paket aktif", stats?.activePackages],
    ["Event aktif", stats?.activeEvents],
    ["Hadiah diklaim", stats?.claims],
  ];

  return (
    <div className="stack">
      <div>
        <h1>Dashboard Admin</h1>
        <p className="small">Masuk sebagai {a.email}</p>
      </div>

      {ibPending > 0 && (
        <Link href="/dashboard/ib" className="alert row space">
          <b>🤝 {ibPending} akun broker menunggu verifikasi</b>
          <span className="btn btn-sm btn-primary">Periksa sekarang</span>
        </Link>
      )}
      {stats && stats.pending > 0 && (
        <Link href="/dashboard/submissions" className="alert row space">
          <b>🔔 {stats.pending} bukti misi menunggu review</b>
          <span className="btn btn-sm btn-primary">Review sekarang</span>
        </Link>
      )}

      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))" }}>
        {items.map(([label, n]) => (
          <div className="stat" key={label}>
            <b>{n ?? "…"}</b>
            <span>{label}</span>
          </div>
        ))}
      </div>

      <h2 className="section-title">Kelola</h2>
      <div className="grid">
        {TILES.map((t) => (
          <Link key={t.href} href={t.href} className="tile">
            <span className="ic">{t.icon}</span>
            <h3>{t.title}</h3>
            <p>{t.text}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
