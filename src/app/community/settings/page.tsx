"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import CommunityNavigation from "@/components/CommunityNavigation";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";
import { useToast } from "@/components/Toast";

type Profile = { nickname:string; username:string; bio:string; visibility:"public"|"private"; dmPolicy:"everyone"|"followers"|"following"|"none"; notifyLikes:boolean; notifyComments:boolean; notifyFollows:boolean; notifyMentions:boolean };
const initial:Profile={nickname:"",username:"",bio:"",visibility:"public",dmPolicy:"followers",notifyLikes:true,notifyComments:true,notifyFollows:true,notifyMentions:true};
export default function CommunitySettingsPage(){
 const {user,login}=useAuth(), toast=useToast(); const [p,setP]=useState<Profile>(initial),[busy,setBusy]=useState(false);
 useEffect(()=>{if(user)void apiFetch<{profile:Profile}>(user,"/api/community/profile").then(d=>setP(d.profile)).catch(e=>toast((e as Error).message,"err"));},[user,toast]);
 function patch(v:Partial<Profile>){setP(old=>({...old,...v}));}
 async function save(){if(!user)return;setBusy(true);try{await apiFetch(user,"/api/community/profile",{method:"PUT",body:JSON.stringify(p)});toast("Pengaturan komunitas tersimpan.","ok");}catch(e){toast((e as Error).message,"err");}finally{setBusy(false);}}
 if(!user)return <div className="gb-panel"><p>Masuk untuk mengatur profil komunitas.</p><button className="btn btn-primary" onClick={login}>Masuk</button></div>;
 return <div className="community-subpage"><CommunityNavigation active="settings"/><div className="gb-page community-subpage-content"><header className="gb-pagehead"><span className="gb-eyebrow">Community Hub</span><h1>Pengaturan Akun Sosial</h1><p>Atur identitas, privasi profil, izin pesan, dan notifikasi interaksi.</p><Link href="/community" className="gb-link">← Kembali ke Community Hub</Link></header>
 <section className="gb-panel gb-form"><label className="field">Nickname<input maxLength={32} value={p.nickname} onChange={e=>patch({nickname:e.target.value})}/></label><label className="field">Username<input maxLength={24} value={p.username} onChange={e=>patch({username:e.target.value.toLowerCase().replace(/[^a-z0-9_]/g,"")})} placeholder="username_unik"/><small className="gb-muted">3–24 karakter, huruf kecil, angka, underscore.</small></label><label className="field">Bio<textarea maxLength={180} rows={3} value={p.bio} onChange={e=>patch({bio:e.target.value})}/></label>
 <label className="field">Privasi profil<select value={p.visibility} onChange={e=>patch({visibility:e.target.value as Profile["visibility"]})}><option value="public">Publik — semua member dapat melihat</option><option value="private">Private — hanya follower yang disetujui</option></select></label>
 <label className="field">Siapa yang boleh mengirim DM?<select value={p.dmPolicy} onChange={e=>patch({dmPolicy:e.target.value as Profile["dmPolicy"]})}><option value="everyone">Semua member</option><option value="followers">Hanya followers saya</option><option value="following">Hanya akun yang saya ikuti</option><option value="none">Tidak menerima DM</option></select></label>
 <div className="gb-panel-head"><b>Notifikasi aktivitas</b></div>
 {([["notifyLikes","Like pada postingan"],["notifyComments","Komentar dan balasan"],["notifyFollows","Follower baru"],["notifyMentions","Mention akun"]] as const).map(([key,label])=><label key={key} className="row space"><span>{label}</span><input type="checkbox" checked={p[key]} onChange={e=>patch({[key]:e.target.checked})}/></label>)}
 <button className="btn btn-primary" disabled={busy} onClick={()=>void save()}>{busy?"Menyimpan…":"Simpan Pengaturan"}</button>
 <p className="gb-note">Pengaturan DM disimpan sekarang sebagai preferensi akun. Pengiriman pesan pribadi belum dibuka sampai enkripsi end-to-end dan penghapusan otomatis selesai diuji.</p>
 </section></div></div>;
}
