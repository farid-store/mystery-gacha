"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/lib/auth/useAdmin";
import { apiFetch } from "@/lib/api";
import { Icon, type IconName } from "@/components/Icon";

type Stats = {
  users: number;
  pulls: number;
  pending: number;
  activeChallenges: number;
  activePackages: number;
  activeEvents: number;
  claims: number;
};

const TILES: { href: string; icon: IconName; title: string; text: string }[] = [
  { href: "/dashboard/tool-access", icon: "sliders", title: "Akses Alat Trading", text: "Atur level minimum Member, Verified, atau VIP untuk setiap alat" },
  { href: "/dashboard/members", icon: "users", title: "Member & Moderator", text: "Cari member, ubah level, kelola akses moderator support" },
  { href: "/dashboard/ib", icon: "link", title: "IB & Partner", text: "Verifikasi akun broker, link partner" },
  { href: "/dashboard/gacha", icon: "gift", title: "Paket Gacha", text: "Buat paket, isi kartu, atur peluang" },
  { href: "/dashboard/redemptions", icon: "layers", title: "Penukaran Kartu", text: "Kartu → hadiah, bonus set" },
  { href: "/dashboard/rewards", icon: "lock", title: "Hadiah Rahasia", text: "Kode, link, gambar/barcode, kredit" },
  { href: "/dashboard/promos", icon: "percent", title: "Kode Promo", text: "Kode kredit gratis" },
  { href: "/dashboard/challenges", icon: "target", title: "Misi", text: "Buat misi dan tugas" },
  { href: "/dashboard/submissions", icon: "check", title: "Review Bukti", text: "Setujui atau tolak bukti misi dan PDF Advance" },
  { href: "/dashboard/verification-history", icon: "clock", title: "Riwayat Verifikasi", text: "Riwayat persetujuan, penolakan, dan perubahan level member" },
  { href: "/dashboard/storage", icon: "layers", title: "Cloud Storage", text: "Pantau kapasitas, cari, unduh, dan bersihkan file orphan R2" },
  { href: "/dashboard/pdf", icon: "book", title: "PDF Module", text: "Unggah dan kelola materi Starter & Advance" },
  { href: "/dashboard/partner-banner", icon: "layout", title: "Banner Partner", text: "Atur gambar iklan dan link affiliate homepage" },
  { href: "/dashboard/events", icon: "calendar", title: "Event", text: "Event dan giveaway" },
  { href: "/dashboard/notifications", icon: "megaphone", title: "Pengumuman", text: "Kirim ke inbox pengguna" },
  { href: "/dashboard/push-members", icon: "bell", title: "Status Push Member", text: "Pantau member yang sudah dan belum mengaktifkan push" },
  { href: "/dashboard/community-moderation", icon: "info", title: "Community Moderation", text: "Review laporan, sembunyikan konten, dan pulihkan postingan/komentar" },
  { href: "/dashboard/support", icon: "info", title: "Ticket Support", text: "Kelola aduan, balas pengguna, dan pantau status tiket" },
  { href: "/dashboard/chat", icon: "info", title: "Live Chat", text: "Balas percakapan langsung dari member dan pengunjung" },
];

export default function DashboardPage() {
  const a = useAdmin();
  const [stats, setStats] = useState<Stats | null>(null);
  const [ibPending, setIbPending] = useState(0);
  const [supportOpen, setSupportOpen] = useState(0);
  const [chatOpen, setChatOpen] = useState(0);
  const [chatUnread, setChatUnread] = useState(0);
  const user = a.status === "admin" ? a.user : null;

  useEffect(() => {
    if (!user) return;
    apiFetch<Stats>(user, "/api/admin/stats").then(setStats).catch(() => {});
    apiFetch<{ pending: unknown[] }>(user, "/api/admin/ib")
      .then((d) => setIbPending(d.pending.length))
      .catch(() => {});
    apiFetch<{ openCount: number }>(user, "/api/admin/support")
      .then((d) => setSupportOpen(d.openCount))
      .catch(() => {});
    apiFetch<{ openCount: number; unreadCount: number }>(user, "/api/admin/chat")
      .then((d) => { setChatOpen(d.openCount); setChatUnread(d.unreadCount); })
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
          <b><Icon name="link" size={16} /> {ibPending} akun broker menunggu verifikasi</b>
          <span className="btn btn-sm btn-primary">Periksa sekarang</span>
        </Link>
      )}
      {chatOpen > 0 && (
        <Link href="/dashboard/chat" className="alert row space">
          <b><Icon name="info" size={16} /> {chatUnread} pesan baru · {chatOpen} percakapan live chat terbuka</b>
          <span className="btn btn-sm btn-primary">Balas chat</span>
        </Link>
      )}
      {supportOpen > 0 && (
        <Link href="/dashboard/support" className="alert row space">
          <b><Icon name="info" size={16} /> {supportOpen} tiket support belum selesai</b>
          <span className="btn btn-sm btn-primary">Buka tiket</span>
        </Link>
      )}
      {stats && stats.pending > 0 && (
        <Link href="/dashboard/submissions" className="alert row space">
          <b><Icon name="bell" size={16} /> {stats.pending} bukti misi menunggu review</b>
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
            <span className="ic"><Icon name={t.icon} size={22} /></span>
            <h3>{t.title}</h3>
            <p>{t.text}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
