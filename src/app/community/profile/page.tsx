"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";
import CommunityNavigation from "@/components/CommunityNavigation";
import CommunityProfileFeed from "@/components/CommunityProfileFeed";

type OwnData = {
  profile: { uid:string; username:string; nickname:string; bio:string; visibility:string };
  postsCount:number;
  posts:{id:string;body:string;type:string;createdAt:string;likeCount:number;commentCount:number;liked:boolean;imageKeys:string[];comments:{id:string;body:string;nickname:string}[]}[];
};
export default function MyCommunityProfilePage() {
  const { user, login } = useAuth();
  const [data, setData] = useState<OwnData|null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    if (!user) return;
    void apiFetch<OwnData>(user, "/api/community/profile")
      .then(result => { if (active) setData(result); })
      .catch(e => { if (active) setError((e as Error).message || "Profil belum dapat dimuat."); });
    return () => { active = false; };
  }, [user]);
  if (!user) return <div className="community-subpage"><CommunityNavigation active="profile"/><div className="gb-page community-subpage-content"><div className="gb-empty"><p>Masuk untuk melihat profil dan postingan Anda.</p><button className="btn btn-primary" onClick={login}>Masuk</button></div></div></div>;
  return <div className="community-subpage"><CommunityNavigation active="profile"/><div className="gb-page community-subpage-content">
    <header className="gb-pagehead"><span className="gb-eyebrow">COMMUNITY PROFILE</span><h1>{data?.profile.nickname ?? "Profil saya"}</h1><p>{data?.profile.username ? "@"+data.profile.username : "Username belum diatur"} </p><p>{data?.profile.bio}</p><div className="row"><span className="gb-link">{data?.postsCount ?? 0} postingan</span><span>{data?.profile.visibility === "private" ? "Private" : "Public"}</span></div><Link className="gb-link" href="/community/settings">Edit profil →</Link></header>
    {error ? <div className="gb-empty">{error}<p><button className="btn btn-secondary" onClick={()=>location.reload()}>Coba lagi</button></p></div> : !data ? <div className="gb-panel">Memuat profil…</div> : <CommunityProfileFeed initialPosts={data.posts}/>}
  </div></div>;
}
