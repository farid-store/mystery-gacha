"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";
import CommunityNavigation from "@/components/CommunityNavigation";
import CommunityImage from "@/components/CommunityImage";

type OwnData = {
  profile: { uid:string; username:string; nickname:string; bio:string; visibility:string };
  postsCount:number;
  posts:{id:string;body:string;type:string;createdAt:string;likeCount:number;commentCount:number;imageKeys:string[]}[];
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
    {error ? <div className="gb-empty">{error}<p><button className="btn btn-secondary" onClick={()=>location.reload()}>Coba lagi</button></p></div> : !data ? <div className="gb-panel">Memuat profil…</div> : <section className="community-feed">{data.posts.map(p=><article className="gb-panel community-post" key={p.id}><div className="gb-panel-head"><b>{p.type === "setup" ? "Trading Setup" : p.type === "discussion" ? "Diskusi" : p.type === "article" ? "Artikel" : "Postingan"}</b><span className="gb-muted">{p.createdAt ? new Date(p.createdAt).toLocaleDateString("id-ID") : ""}</span></div>{p.body && <p>{p.body}</p>}{p.imageKeys.length>0&&<div className="community-post-images">{p.imageKeys.map((key,i)=><CommunityImage key={key} imageKey={key} alt={"Lampiran "+(i+1)}/>)}</div>}<span className="gb-muted">{p.likeCount} suka · {p.commentCount} komentar</span></article>)}{!data.posts.length&&<div className="gb-empty">Anda belum memiliki postingan.</div>}</section>}
  </div></div>;
}
