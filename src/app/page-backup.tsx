"use client";

import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";
import { INITIAL_CREDITS } from "@/lib/gacha-constants";

const TILES = [
  { href: "/challenges", icon: "🎯", title: "Misi", text: "Selesaikan tugas dari admin, lalu klaim hadiahnya." },
  { href: "/collection", icon: "🃏", title: "Koleksi", text: "Lihat semua kartu yang sudah kamu kumpulkan." },
  { href: "/events", icon: "🎉", title: "Event", text: "Event dan giveaway yang sedang berlangsung." },
];

const STEPS = [
  { n: "1", title: "Pilih paket", text: "Tekan tombol buka, hasilnya diundi aman di server." },
  { n: "2", title: "Ketuk atau geser", text: "Robek segel paket dan lihat kartu yang keluar." },
  { n: "3", title: "Kumpulkan", text: "Semua kartu tersimpan di koleksimu." },
];

export default function HomePage() {
  const { user, loading, login } = useAuth();

  return (
    <div className="stack" style={{ gap: 28 }}>
      <section className="hero">
        <div className="floatpack" />
        <h1>Buka paket.<br />Kumpulkan kartu.</h1>
        <p>
          {user
            ? `Halo, ${user.displayName ?? "Pemain"}! Siap membuka paket hari ini?`
            : `Masuk dengan Google dan dapatkan ${INITIAL_CREDITS} kredit gratis untuk mulai bermain.`}
        </p>
        <div className="row" style={{ justifyContent: "center" }}>
          <Link href="/gacha" className="btn btn-primary btn-lg btn-glow">🎁 Buka Paket</Link>
          {!loading && !user && (
            <button className="btn btn-lg" onClick={login}>Masuk</button>
          )}
        </div>
      </section>

      <section className="grid">
        {TILES.map((t) => (
          <Link key={t.href} href={t.href} className="tile">
            <span className="ic">{t.icon}</span>
            <h3>{t.title}</h3>
            <p>{t.text}</p>
          </Link>
        ))}
      </section>

      <section className="stack">
        <h2 className="section-title">Cara main</h2>
        <div className="steps">
          {STEPS.map((s) => (
            <div className="tile" key={s.n}>
              <span className="step"><b>{s.n}</b>{s.title}</span>
              <p>{s.text}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
