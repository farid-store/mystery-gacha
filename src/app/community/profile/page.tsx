"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";
import CommunityNavigation from "@/components/CommunityNavigation";

type OwnProfile = { username:string; nickname:string };
export default function MyCommunityProfilePage() {
  const { user, login } = useAuth();
  const router = useRouter();
  const [message, setMessage] = useState("Memuat profil komunitas…");
  useEffect(() => {
    let active = true;
    if (!user) return;
    void apiFetch<{profile:OwnProfile}>(user, "/api/community/profile")
      .then(({profile}) => {
        if (!active) return;
        if (profile.username) router.replace("/community/u/" + encodeURIComponent(profile.username));
        else setMessage("Username komunitas belum dibuat. Lengkapi profil Anda terlebih dahulu.");
      })
      .catch(() => { if (active) setMessage("Profil belum dapat dimuat. Coba lagi beberapa saat."); });
    return () => { active = false; };
  }, [user, router]);
  if (!user) return <div className="community-subpage"><CommunityNavigation active="profile"/><div className="gb-page community-subpage-content"><div className="gb-empty"><p>Masuk untuk melihat profil dan postingan Anda.</p><button className="btn btn-primary" onClick={login}>Masuk</button></div></div></div>;
  return <div className="community-subpage"><CommunityNavigation active="profile"/><div className="gb-page community-subpage-content"><div className="gb-panel"><h1>Profil saya</h1><p>{message}</p>{message.includes("belum dibuat")&&<Link className="btn btn-primary" href="/community/settings">Buat profil komunitas</Link>}</div></div></div>;
}
