"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";

const TITLES: Record<string, string> = {
  "/terminal": "Alat Trading",
  "/account-dashboard": "Account Dashboard",
  "/partner": "Partner",
  "/pdf-module": "E-Learning",
  "/hiburan": "Rewards",
  "/gacha": "Gacha",
  "/collection": "Koleksi",
  "/challenges": "Challenges",
  "/rewards": "Rewards",
  "/events": "Events",
  "/community": "Community",
  "/community/messages": "Pesan",
  "/community/discover": "Temukan trader",
  "/community/requests": "Koneksi",
  "/community/profile": "Profil Community",
  "/community/settings": "Pengaturan Community",
  "/member": "Akun",
  "/notifications": "Notifikasi",
  "/support": "Support",
  "/vip-indicator": "VIP Indicator",
  "/moderator": "Moderator",
  "/dashboard": "Dashboard Admin",
};

function titleFor(path: string): string {
  if (TITLES[path]) return TITLES[path];
  if (path.startsWith("/t/")) {
    const name = path.slice(3).split("/")[0] || "tool";
    return name.split("-").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
  }
  if (path.startsWith("/dashboard/")) return "Dashboard Admin";
  if (path.startsWith("/challenges/")) return "Detail Challenge";
  if (path.startsWith("/community/messages/")) return "Percakapan";
  return path.split("/").filter(Boolean).pop()?.split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ") || "Golden Break";
}

function parentFor(path: string): string {
  if (path.startsWith("/t/") || path === "/account-dashboard") return "/terminal";
  if (path.startsWith("/community/messages/")) return "/community/messages";
  if (path.startsWith("/community/")) return "/community";
  if (path.startsWith("/dashboard/")) return "/dashboard";
  if (path.startsWith("/challenges/")) return "/challenges";
  if (["/notifications", "/support", "/partner", "/pdf-module", "/vip-indicator", "/moderator"]
    .some((route) => path.startsWith(route))) return "/member";
  return "/";
}

const HISTORY_KEY = "gb-mobile-navigation-current";

export function MobilePageHeader() {
  const pathname = usePathname();
  const path = pathname || "/";
  const router = useRouter();
  const [backTarget, setBackTarget] = useState("/");

  useEffect(() => {
    try {
      const previous = sessionStorage.getItem(HISTORY_KEY);
      setBackTarget(previous && previous !== path ? previous : parentFor(path));
      sessionStorage.setItem(HISTORY_KEY, path);
    } catch {
      setBackTarget(parentFor(path));
    }
  }, [path]);

  if (path === "/") return null;

  return (
    <div className="gb-mobile-pagehead">
      <button type="button" onClick={() => router.push(backTarget)} aria-label="Kembali ke halaman sebelumnya">
        <Icon name="arrow-right" size={18} className="gb-back-icon" />
      </button>
      <span>{titleFor(path)}</span>
    </div>
  );
}
