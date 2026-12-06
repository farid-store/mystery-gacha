"use client";

import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";

export function Nav() {
  const { user, loading, login, logout } = useAuth();

  return (
    <header className="nav">
      <Link href="/" className="brand">
        MYSTERY <span>GACHA</span>
      </Link>
      <nav className="row navlinks">
        <Link href="/gacha" className="navlink">Gacha</Link>
        <Link href="/challenges" className="navlink">Challenges</Link>
        <Link href="/events" className="navlink">Events</Link>
        {user && <Link href="/collection" className="navlink">Koleksi</Link>}
        {user && <Link href="/notifications" className="navlink">Notifikasi</Link>}
        {loading ? null : user ? (
          <>
            <Link href="/dashboard" className="navlink">Dashboard</Link>
            <button className="btn" onClick={logout}>Keluar</button>
          </>
        ) : (
          <button className="btn btn-primary" onClick={login}>
            Masuk
          </button>
        )}
      </nav>
    </header>
  );
}
