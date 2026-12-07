"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";
import { BRAND, levelInfo } from "@/lib/brand";

// 5 item untuk navigasi bawah (HP)
const ITEMS = [
  { href: "/", label: "Home", icon: "🏠" },
  { href: "/challenges", label: "Misi", icon: "🎯" },
  { href: "/gacha", label: "Gacha", icon: "🎁", main: true },
  { href: "/member", label: "Member", icon: "👑" },
  { href: "/rewards", label: "Bonus", icon: "💎" },
];

// Tambahan hanya di desktop
const EXTRA = [
  { href: "/collection", label: "Koleksi" },
  { href: "/events", label: "Event" },
];

export function Nav() {
  const { user, loading, login, logout } = useAuth();
  const path = usePathname();
  const [unread, setUnread] = useState(0);
  const [isAdmin, setIsAdmin] = useState(false);
  const [level, setLevel] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setIsAdmin(false);
      setLevel(null);
      return;
    }
    let off = false;
    apiFetch<{ isAdmin: boolean; level: string }>(user, "/api/member/me")
      .then((m) => {
        if (off) return;
        setIsAdmin(m.isAdmin);
        setLevel(m.level);
      })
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
  const info = level ? levelInfo(level) : null;

  return (
    <>
      <header className="nav">
        <Link href="/" className="brand">
          {BRAND.name.toUpperCase().split(" ")[0]} <span>{BRAND.name.toUpperCase().split(" ").slice(1).join(" ")}</span>
        </Link>
        <nav className="row navlinks">
          {ITEMS.map((i) => (
            <Link key={i.href} href={i.href} className={`navlink desk ${on(i.href) ? "on" : ""}`}>
              {i.label}
            </Link>
          ))}
          {EXTRA.map((i) => (
            <Link key={i.href} href={i.href} className={`navlink desk ${on(i.href) ? "on" : ""}`}>
              {i.label}
            </Link>
          ))}
          <a href={BRAND.terminalUrl} target="_blank" rel="noopener noreferrer" className="navlink desk">
            Terminal ↗
          </a>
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
          {info && (
            <Link href="/member" className="pill" style={{ color: info.color }}>
              {info.icon} {info.name}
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
