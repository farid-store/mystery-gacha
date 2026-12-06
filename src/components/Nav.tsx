"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";

const ITEMS = [
  { href: "/", label: "Home", icon: "🏠" },
  { href: "/challenges", label: "Misi", icon: "🎯" },
  { href: "/gacha", label: "Gacha", icon: "🎁", main: true },
  { href: "/collection", label: "Koleksi", icon: "🃏" },
  { href: "/rewards", label: "Bonus", icon: "💎" },
];

export function Nav() {
  const { user, loading, login, logout } = useAuth();
  const path = usePathname();
  const [unread, setUnread] = useState(0);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (!user) {
      setIsAdmin(false);
      return;
    }
    let off = false;
    apiFetch<{ isAdmin: boolean }>(user, "/api/me")
      .then((m) => !off && setIsAdmin(m.isAdmin))
      .catch(() => {});
    return () => {
      off = true;
    };
  }, [user]);

  useEffect(() => {
    if (!user) {
      setUnread(0);
      return;
    }
    let off = false;
    apiFetch<{ unread: number }>(user, "/api/notifications")
      .then((n) => !off && setUnread(n.unread))
      .catch(() => {});
    return () => {
      off = true;
    };
  }, [user, path]);

  const on = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  return (
    <>
      <header className="nav">
        <Link href="/" className="brand">
          MYSTERY <span>GACHA</span>
        </Link>
        <nav className="row navlinks">
          {ITEMS.map((i) => (
            <Link key={i.href} href={i.href} className={`navlink desk ${on(i.href) ? "on" : ""}`}>
              {i.label}
            </Link>
          ))}
          <Link href="/events" className={`navlink desk ${on("/events") ? "on" : ""}`}>Event</Link>
          {isAdmin && (
            <Link href="/dashboard" className={`navlink ${on("/dashboard") ? "on" : ""}`}>
              ⚙️ Admin
            </Link>
          )}
          {user && (
            <Link href="/notifications" className={`navlink ${on("/notifications") ? "on" : ""}`} aria-label="Notifikasi">
              🔔
              {unread > 0 && <span className="dot">{unread > 9 ? "9+" : unread}</span>}
            </Link>
          )}
          {loading ? null : user ? (
            <button className="btn btn-sm" onClick={logout}>Keluar</button>
          ) : (
            <button className="btn btn-primary btn-sm" onClick={login}>Masuk</button>
          )}
        </nav>
      </header>

      <nav className="bottomnav" aria-label="Menu utama">
        {ITEMS.map((i) => (
          <Link key={i.href} href={i.href} className={`bn ${on(i.href) ? "on" : ""} ${i.main ? "main" : ""}`}>
            <span className="ic">{i.icon}</span>
            <span>{i.label}</span>
          </Link>
        ))}
      </nav>
    </>
  );
}
