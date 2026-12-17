"use client";

import Link from "next/link";
import { useSupportStaff } from "@/lib/auth/useSupportStaff";

export default function ModeratorHomePage() {
  const a = useSupportStaff();
  if (a.status === "loading") return <div className="skeleton" style={{height:180}} />;
  if (a.status !== "staff") return <p className="muted">Akses moderator diperlukan.</p>;
  return <div className="stack">
    <div><span className="gb-eyebrow">SUPPORT WORKSPACE</span><h1>Panel Moderator</h1><p className="small">Akses terbatas untuk membantu member dan pengunjung. Pengaturan sistem tetap hanya untuk admin.</p></div>
    <div className="grid">
      <Link href="/dashboard/chat" className="tile"><h3>Live Chat</h3><p>Balas pertanyaan, kirim lampiran, dan teruskan percakapan menjadi tiket.</p></Link>
      <Link href="/dashboard/support" className="tile"><h3>Ticket Support</h3><p>Kelola antrean, balas laporan, dan perbarui status tiket.</p></Link>
    </div>
    <section className="card stack"><b>Batas akses moderator</b><p className="small muted">Moderator tidak dapat mengubah membership, saldo, reward, pembayaran, verifikasi partner, PDF, storage, pengumuman global, atau mengangkat moderator lain. Semua tindakan support tetap tercatat pada log aktivitas.</p></section>
  </div>;
}
