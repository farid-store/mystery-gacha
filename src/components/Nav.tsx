"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";
import { BRAND, type LevelKey } from "@/lib/brand";
import { Icon, LevelBadge, type IconName } from "@/components/Icon";
import { getViewAs, setViewAs, type ViewAs } from "@/lib/viewas";
import { AccountMenuSheet } from "@/components/AccountMenuSheet";

const REWARD_PATHS = ["/hiburan", "/gacha", "/challenges", "/collection", "/rewards", "/events"];
const ACCOUNT_PATHS = ["/member", "/notifications", "/support", "/dashboard", "/moderator", "/partner", "/pdf-module", "/vip-indicator"];

const TOP_LINKS: { href: string; label: string; match: (p: string) => boolean }[] = [
  { href: "/", label: "Beranda", match: (p) => p === "/" },
  { href: "/terminal", label: "Alat Trading", match: (p) => p.startsWith("/terminal") || p.startsWith("/t/") || p.startsWith("/account-dashboard") },
  { href: "/partner", label: "Partner", match: (p) => p.startsWith("/partner") },
  { href: "/pdf-module", label: "PDF Module", match: (p) => p.startsWith("/pdf-module") },
  { href: "/hiburan", label: "Rewards", match: (p) => REWARD_PATHS.some((x) => p.startsWith(x)) },
  { href: "/community", label: "Community", match: (p) => p.startsWith("/community") },
  { href: "/support", label: "Support", match: (p) => p.startsWith("/support") },
];

const TABS: { href:string; label:string; icon:IconName; match:(p:string)=>boolean }[] = [
 {href:"/community",label:"Community",icon:"users",match:p=>p.startsWith("/community")},
 {href:"/hiburan",label:"Rewards",icon:"gift",match:p=>REWARD_PATHS.some(x=>p.startsWith(x))},
 {href:"/partner",label:"Partner",icon:"link",match:p=>p.startsWith("/partner")},
 {href:"/",label:"Home",icon:"home",match:p=>p==="/"},
 {href:"/terminal",label:"Alat",icon:"candles",match:p=>p.startsWith("/terminal")||p.startsWith("/t/")||p.startsWith("/account-dashboard")},
 {href:"/pdf-module",label:"E-Learning",icon:"book",match:p=>p.startsWith("/pdf-module")},
 {href:"/member",label:"Akun",icon:"user",match:p=>ACCOUNT_PATHS.some(x=>p.startsWith(x))},
];

const VIEW_OPTIONS: { v: ViewAs; label: string }[] = [
  { v: "", label: "Admin" },
  { v: "member", label: "Member" },
  { v: "verified", label: "Verified" },
  { v: "vip", label: "VIP" },
];

export function Nav() {
  const { user, loading, login, logout } = useAuth();
  const path = usePathname();
  const [unread, setUnread] = useState(0);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isModerator, setIsModerator] = useState(false);
  const [level, setLevel] = useState<LevelKey | null>(null);
  const [open, setOpen] = useState(false);
  const [viewAs, setView] = useState<ViewAs>("");
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setView(getViewAs());
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [path]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if ((e.target as Element).closest?.(".gb-account-sheet-root")) return;
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!user) {
      setIsAdmin(false);
      setIsModerator(false);
      setLevel(null);
      return;
    }
    let off = false;
    apiFetch<{ isAdmin: boolean; isModerator?: boolean; level: LevelKey }>(user, "/api/member/me")
      .then((m) => {
        if (off) return;
        setIsAdmin(m.isAdmin);
        setIsModerator(m.isModerator === true);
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

  function changeView(v: ViewAs) {
    setViewAs(v);
    setView(v);
    window.location.reload();
  }

  function openLiveChat() {
    setOpen(false);
    window.dispatchEvent(new Event("gb:open-live-chat"));
  }

  const initial = (user?.displayName ?? user?.email ?? "?").trim().charAt(0).toUpperCase();

  return (
    <>
      <header className="gb-header">
        <div className="gb-header-inner">
          <Link href="/" className="gb-logo" aria-label={`${BRAND.name} - beranda`}>
            <span className="gb-logo-mark" aria-hidden="true">GB</span>
            <span className="gb-logo-text">
              <b>{BRAND.name}</b>
              <small>{BRAND.suffix}</small>
            </span>
          </Link>

          <nav className="gb-nav" aria-label="Menu utama">
            {TOP_LINKS.map((l) => (
              <Link key={l.href} href={l.href} className={l.match(path) ? "on" : ""}>
                {l.label}
              </Link>
            ))}
          </nav>

          <div className="gb-actions">
            <button type="button" className="gb-iconbtn gb-mobile-chat-trigger" onClick={openLiveChat} aria-label="Buka Live Chat"><Icon name="message-circle" size={19}/></button>
            {loading ? null : !user ? (
              <>
                <button className="btn btn-ghost btn-sm gb-hide-sm" onClick={login}>Masuk</button>
                <Link href="/partner" className="btn btn-primary btn-sm">Buka akun</Link>
              </>
            ) : (
              <>
                <Link href="/notifications" className="gb-iconbtn" aria-label="Notifikasi">
                  <Icon name="bell" size={19} />
                  {unread > 0 && <span className="gb-dot">{unread > 9 ? "9+" : unread}</span>}
                </Link>
                {level && (
                  <Link href="/member" className="gb-levelpill gb-hide-sm">
                    <LevelBadge level={level} size={15} />
                  </Link>
                )}
                <div className="gb-menu-wrap" ref={menuRef}>
                  <button
                    className="gb-avatar"
                    onClick={() => setOpen((o) => !o)}
                    aria-haspopup="menu"
                    aria-expanded={open}
                    aria-label="Menu akun"
                  >
                    {initial}
                  </button>
                  {open && (
                    <div className="gb-menu" role="menu">
                      <div className="gb-menu-head">
                        <b>{user.displayName ?? "Member"}</b>
                        <span>{user.email}</span>
                        {level && <LevelBadge level={level} size={15} />}
                      </div>
                      <Link href="/member" className="gb-menu-item" role="menuitem">
                        <Icon name="user" size={17} /> Akun Member
                      </Link>
                      <Link href="/community" className="gb-menu-item" role="menuitem"><Icon name="users" size={17} /> Community Hub</Link>
                      <Link href="/community/settings" className="gb-menu-item" role="menuitem"><Icon name="sliders" size={17} /> Pengaturan Sosial</Link>
                      <Link href="/support" className="gb-menu-item" role="menuitem"><Icon name="info" size={17} /> Ticket Support</Link>
                      <Link href="/notifications" className="gb-menu-item" role="menuitem">
                        <Icon name="bell" size={17} /> Notifikasi
                      </Link>
                      <Link href="/partner" className="gb-menu-item" role="menuitem"><Icon name="link" size={17}/> Partner</Link>
                      <Link href="/pdf-module" className="gb-menu-item" role="menuitem"><Icon name="book" size={17}/> E-Learning</Link>
                      <button type="button" className="gb-menu-item" role="menuitem" onClick={openLiveChat}>
                        <Icon name="message-circle" size={17} /> Live Chat
                      </button>
                      <Link href="/rewards" className="gb-menu-item" role="menuitem">
                        <Icon name="gift" size={17} /> Bonus dan check-in
                      </Link>
                      {isModerator && !isAdmin && <Link href="/moderator" className="gb-menu-item" role="menuitem"><Icon name="users" size={17} /> Panel Moderator</Link>}
                      {isAdmin && (
                        <>
                          <Link href="/dashboard" className="gb-menu-item" role="menuitem">
                            <Icon name="sliders" size={17} /> Dashboard Admin
                          </Link>
                          <div className="gb-menu-sep" />
                          <div className="gb-menu-label">Lihat sebagai (uji penguncian)</div>
                          <div className="gb-seg" role="group" aria-label="Lihat sebagai">
                            {VIEW_OPTIONS.map((o) => (
                              <button
                                key={o.label}
                                className={viewAs === o.v ? "on" : ""}
                                onClick={() => changeView(o.v)}
                              >
                                {o.label}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                      <div className="gb-menu-sep" />
                      <button className="gb-menu-item" onClick={logout} role="menuitem">
                        <Icon name="logout" size={17} /> Keluar
                      </button>
                    </div>
                  )}
                  <AccountMenuSheet open={open} onClose={() => setOpen(false)}>

                      <div className="gb-menu-head">
                        <b>{user.displayName ?? "Member"}</b>
                        <span>{user.email}</span>
                        {level && <LevelBadge level={level} size={15} />}
                      </div>
                      <Link href="/member" className="gb-menu-item" role="menuitem">
                        <Icon name="user" size={17} /> Akun Member
                      </Link>
                      <Link href="/community" className="gb-menu-item" role="menuitem"><Icon name="users" size={17} /> Community Hub</Link>
                      <Link href="/community/settings" className="gb-menu-item" role="menuitem"><Icon name="sliders" size={17} /> Pengaturan Sosial</Link>
                      <Link href="/support" className="gb-menu-item" role="menuitem"><Icon name="info" size={17} /> Ticket Support</Link>
                      <Link href="/notifications" className="gb-menu-item" role="menuitem">
                        <Icon name="bell" size={17} /> Notifikasi
                      </Link>
                      <Link href="/partner" className="gb-menu-item" role="menuitem"><Icon name="link" size={17}/> Partner</Link>
                      <Link href="/pdf-module" className="gb-menu-item" role="menuitem"><Icon name="book" size={17}/> E-Learning</Link>
                      <button type="button" className="gb-menu-item" role="menuitem" onClick={openLiveChat}>
                        <Icon name="message-circle" size={17} /> Live Chat
                      </button>
                      <Link href="/rewards" className="gb-menu-item" role="menuitem">
                        <Icon name="gift" size={17} /> Bonus dan check-in
                      </Link>
                      {isModerator && !isAdmin && <Link href="/moderator" className="gb-menu-item" role="menuitem"><Icon name="users" size={17} /> Panel Moderator</Link>}
                      {isAdmin && (
                        <>
                          <Link href="/dashboard" className="gb-menu-item" role="menuitem">
                            <Icon name="sliders" size={17} /> Dashboard Admin
                          </Link>
                          <div className="gb-menu-sep" />
                          <div className="gb-menu-label">Lihat sebagai (uji penguncian)</div>
                          <div className="gb-seg" role="group" aria-label="Lihat sebagai">
                            {VIEW_OPTIONS.map((o) => (
                              <button
                                key={o.label}
                                className={viewAs === o.v ? "on" : ""}
                                onClick={() => changeView(o.v)}
                              >
                                {o.label}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                      <div className="gb-menu-sep" />
                      <button className="gb-menu-item" onClick={logout} role="menuitem">
                        <Icon name="logout" size={17} /> Keluar
                      </button>
                  </AccountMenuSheet>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {!path.startsWith("/community/messages/") && <nav className="gb-tabbar" aria-label="Navigasi bawah">
        {TABS.map(t => (
          <Link
            key={t.href}
            href={t.href}
            aria-label={t.label}
            title={t.label}
            className={`gb-tab ${t.match(path) ? "on" : ""} ${t.href === "/" ? "gb-tab-home" : ""}`}
          >
            <span className="gb-tab-icon"><Icon name={t.icon} size={22}/></span>
            <span className="gb-tab-label">{t.label}</span>
          </Link>
        ))}
      </nav>}
    </>
  );
}
