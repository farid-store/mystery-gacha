"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import CommunityNavigation from "@/components/CommunityNavigation";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";

type RequestItem={uid:string;nickname:string;username:string;bio:string;createdAt:string};
export default function CommunityRequestsPage(){
 const {user}=useAuth();const [items,setItems]=useState<RequestItem[]>([]),[busy,setBusy]=useState("");
 const load=useCallback(async()=>{if(!user)return;const d=await apiFetch<{requests:RequestItem[]}>(user,"/api/community/follow-requests");setItems(d.requests);},[user]);
 useEffect(()=>{void load().catch(()=>{});},[load]);
 async function decide(uid:string,action:"approve"|"reject"){if(!user)return;setBusy(uid+action);try{await apiFetch(user,"/api/community/follow-requests",{method:"POST",body:JSON.stringify({uid,action})});await load();}finally{setBusy("");}}
 if(!user)return <div className="community-subpage"><CommunityNavigation active="requests"/><div className="gb-page community-subpage-content"><div className="gb-panel"><p>Silakan masuk melalui navigasi utama untuk melihat permintaan follow.</p></div></div></div>;
 return <div className="community-subpage"><CommunityNavigation active="requests"/><div className="gb-page community-subpage-content"><header className="gb-pagehead"><span className="gb-eyebrow">Community Hub</span><h1>Permintaan Follow</h1><p>Setujui atau tolak akun yang ingin mengikuti profil private Anda.</p><Link className="gb-link" href="/community">← Kembali ke Community Hub</Link></header>
 <section className="community-feed">{items.map(x=><article className="gb-panel community-post" key={x.uid}><div className="gb-panel-head"><div><b>{x.nickname}</b><div className="gb-muted">@{x.username}</div></div><Link className="gb-link" href={"/community/u/"+x.username}>Lihat profil</Link></div><p>{x.bio}</p><div className="row"><button className="btn btn-primary btn-sm" disabled={!!busy} onClick={()=>void decide(x.uid,"approve")}>{busy===x.uid+"approve"?"Memproses…":"Terima"}</button><button className="btn btn-ghost btn-sm" disabled={!!busy} onClick={()=>void decide(x.uid,"reject")}>Tolak</button></div></article>)}{!items.length&&<div className="gb-empty">Tidak ada permintaan follow saat ini.</div>}</section></div></div>;
}
