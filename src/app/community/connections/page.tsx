"use client";
import { Suspense, useCallback,useEffect,useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import CommunityNavigation from "@/components/CommunityNavigation";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";
type Person={uid:string;nickname:string;username:string;bio:string};
function CommunityConnectionsContent(){
 const {user,login}=useAuth(),params=useSearchParams(),uid=params.get("uid")||"",type=params.get("type")==="following"?"following":"followers";
 const [items,setItems]=useState<Person[]>([]),[owner,setOwner]=useState("Member"),[error,setError]=useState("");
 const load=useCallback(async()=>{if(!user)return;try{const d=await apiFetch<{items:Person[];profile:{nickname:string}}>(user,"/api/community/connections?uid="+encodeURIComponent(uid)+"&type="+type);setItems(d.items);setOwner(d.profile.nickname);}catch(e){setError(e instanceof Error?e.message:"Daftar koneksi gagal dimuat.");}},[user,uid,type]);
 useEffect(()=>{void load();},[load]);
 if(!user)return <div className="gb-panel"><p>Masuk untuk melihat daftar koneksi.</p><button className="btn btn-primary" onClick={login}>Masuk</button></div>;
 return <div className="community-subpage"><CommunityNavigation active="requests"/><div className="gb-page community-subpage-content"><header className="gb-pagehead"><span className="gb-eyebrow">Community Hub</span><h1>{type==="followers"?"Followers":"Following"}</h1><p>{owner}</p><Link className="gb-link" href={uid?"/community":"/community"}>← Kembali</Link></header><section className="gb-panel stack">{error&&<p className="alert">{error}</p>}{items.map(p=><article className="community-person row space" key={p.uid}><div><Link className="gb-link" href={"/community/u/"+p.username}><b>{p.nickname}</b></Link><div className="gb-muted">@{p.username}</div><p>{p.bio}</p></div><Link className="btn btn-outline btn-sm" href={"/community/u/"+p.username}>Profil</Link></article>)}{!error&&!items.length&&<div className="gb-empty">Belum ada akun pada daftar ini.</div>}</section></div></div>;
}


export default function CommunityConnectionsPage(){
 return <Suspense fallback={<div className="gb-panel">Memuat koneksi...</div>}><CommunityConnectionsContent /></Suspense>;
}

// Community page wrapper closes the shared subpage shell.
