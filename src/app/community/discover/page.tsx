"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import CommunityNavigation from "@/components/CommunityNavigation";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";

type Person={uid:string;nickname:string;username:string;bio:string;followStatus:string};
export default function CommunityDiscoverPage(){
 const {user,login}=useAuth();const [query,setQuery]=useState(""),[items,setItems]=useState<Person[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const search=useCallback(async()=>{if(!user||query.trim().length<2){setItems([]);return;}setBusy(true);setError("");try{const d=await apiFetch<{items:Person[]}>(user,"/api/community/discover?q="+encodeURIComponent(query.trim()));setItems(d.items);}catch(e){setError(e instanceof Error?e.message:"Pencarian gagal.");}finally{setBusy(false);}},[user,query]);
 useEffect(()=>{if(query.trim().length<2){setItems([]);setError("");return;}const id=window.setTimeout(()=>void search(),300);return()=>window.clearTimeout(id);},[query,search]);
 if(!user)return <div className="community-subpage"><CommunityNavigation active="discover"/><div className="gb-page community-subpage-content"><div className="gb-panel"><p>Masuk untuk mencari member komunitas.</p><button className="btn btn-primary" onClick={login}>Masuk</button></div></div></div>;
 return <div className="community-subpage"><CommunityNavigation active="discover"/><div className="gb-page community-subpage-content"><header className="gb-pagehead"><span className="gb-eyebrow">Community Hub</span><h1>Temukan Member</h1><p>Cari berdasarkan nama pengguna maupun username.</p><div className="row"><Link className="gb-link" href="/community">← Feed</Link><Link className="gb-link" href="/community/requests">Permintaan follow</Link></div></header>
 <section className="gb-panel stack"><label className="field">Cari member<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Nama pengguna atau @username" maxLength={40}/></label><span className="gb-muted">{busy?"Mencari…":query.trim().length<2?"Ketik minimal 2 karakter":items.length+" profil ditemukan"}</span>{error&&<p className="alert">{error}</p>}
 {items.map(p=>{const href="/community/u/"+encodeURIComponent(p.username||p.uid);return <article className="community-person row space" key={p.uid}><div><Link className="gb-link" href={href}><b>{p.nickname}</b></Link><div className="gb-muted">{p.username?"@"+p.username:"Username belum diatur"}</div><p>{p.bio}</p></div><div className="row"><Link className="btn btn-outline btn-sm" href={href}>Profil</Link><Link className="btn btn-ghost btn-sm" href={"/community/messages?to="+encodeURIComponent(p.uid)}>Pesan</Link></div></article>;})}
 {!busy&&query.trim().length>=2&&!items.length&&!error&&<div className="gb-empty">Tidak ada profil publik yang cocok.</div>}</section></div></div>;
}
