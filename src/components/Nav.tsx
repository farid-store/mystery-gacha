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
      <div className="row">
        {loading ? null : user ? (
          <>
            <Link href="/dashboard" className="btn">Dashboard</Link>
            <button className="btn" onClick={logout}>Keluar</button>
          </>
        ) : (
          <button className="btn btn-primary" onClick={login}>
            Masuk dengan Google
          </button>
        )}
      </div>
    </header>
  );
}
