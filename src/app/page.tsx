"use client";

import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";

const sections = [
  { tag: "Segera", title: "Gacha", text: "Buka paket 3D dan dapatkan hadiah acak dari server." },
  { tag: "Segera", title: "Challenges", text: "Ikuti misi yang dibuat admin dan klaim hadiahnya." },
  { tag: "Segera", title: "Events", text: "Event dan giveaway yang sedang aktif." },
  { tag: "Segera", title: "Notifikasi", text: "Pusat notifikasi dan push untuk event baru." },
];

export default function HomePage() {
  const { user, loading, login } = useAuth();

  return (
    <div className="stack">
      <section className="hero">
        <h1>Buka paket. Selesaikan misi. Klaim hadiah.</h1>
        <p>
          Mystery Gacha: pengalaman koleksi hadiah digital dengan misi komunitas
          yang dikelola langsung oleh admin.
        </p>
        {loading ? null : user ? (
          <p className="muted">Halo, {user.displayName ?? user.email}.</p>
        ) : (
          <button className="btn btn-primary" onClick={login}>
            Mulai dengan Google
          </button>
        )}
        {user && (
          <div style={{ marginTop: 12 }}>
            <Link href="/dashboard" className="btn">Buka Dashboard</Link>
          </div>
        )}
      </section>

      <section className="grid">
        {sections.map((s) => (
          <div className="card" key={s.title}>
            <span className="badge">{s.tag}</span>
            <h3>{s.title}</h3>
            <p>{s.text}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
