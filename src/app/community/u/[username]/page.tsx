"use client";
import { useCallback,useEffect,useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import CommunityNavigation from "@/components/CommunityNavigation";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";
import CommunityProfileFeed from "@/components/CommunityProfileFeed";
type ProfileData={profile:{uid:string;nickname:string;username:string;bio:string;visibility:string};own:boolean;followStatus:string;followers:number;following:number;postsCount:number;locked:boolean;posts:{id:string;body:string;type:string;createdAt:string;likeCount:number;commentCount:number;liked:boolean;imageKeys:string[];comments:{id:string;body:string;nickname:string}[]}[]};
export default function CommunityPublicProfile(){
 const {username}=useParams<{username:string}>(),{user,login}=useAuth();const [data,setData]=useState<ProfileData|null>(null),[busy,setBusy]=useState(false);
 const load=useCallback(async()=>{if(!user||!username)return;setData(await apiFetch<ProfileData>(user,"/api/community/profile/"+encodeURIComponent(username)));},[user,username]);
 useEffect(()=>{void load().catch(()=>setData(null));},[load]);
 async function follow(){if(!user||!data)return;setBusy(true);try{if(data.followStatus==="active"||data.followStatus==="pending")await apiFetch(user,"/api/community/follow",{method:"DELETE",body:JSON.stringify({uid:data.profile.uid})});else await apiFetch(user,"/api/community/follow",{method:"POST",body:JSON.stringify({uid:data.profile.uid})});await load();}finally{setBusy(false);}}
 if(!user)return <div className="gb-panel"><p>Masuk untuk melihat profil komunitas.</p><button className="btn btn-primary" onClick={login}>Masuk</button></div>;
 if(!data)return <div className="gb-page"><div className="gb-empty">Profil tidak ditemukan atau belum dapat dimuat.</div></div>;
 return <div className="community-subpage"><CommunityNavigation active="profile"/><div className="gb-page community-subpage-content"><header className="gb-pagehead"><span className="gb-eyebrow">Community Profile</span><h1>{data.profile.nickname}</h1><p>@{data.profile.username}</p><p>{data.profile.bio}</p><div className="row"><span className="gb-link">{data.postsCount} postingan</span><Link className="gb-link" href={"/community/connections?uid="+data.profile.uid+"&type=followers"}>{data.followers} followers</Link><Link className="gb-link" href={"/community/connections?uid="+data.profile.uid+"&type=following"}>{data.following} following</Link><span>{data.profile.visibility==="private"?"Private":"Public"}</span></div>
 {data.own?<Link className="gb-link" href="/community/settings">Edit profil →</Link>:<div className="row"><button className="btn btn-primary" disabled={busy} onClick={()=>void follow()}>{data.followStatus==="active"?"Mengikuti":data.followStatus==="pending"?"Batalkan permintaan":"Ikuti"}</button><Link className="btn btn-outline" href={"/community/messages?to="+encodeURIComponent(data.profile.uid)}>Kirim pesan</Link></div>}
 </header>{data.own&&<Link className="gb-link" href="/community/requests">Kelola permintaan follow →</Link>}
 {data.locked?<section className="gb-panel"><b>Profil ini private</b><p>Postingan hanya terlihat setelah pemilik menyetujui permintaan follow Anda.</p></section>:<CommunityProfileFeed initialPosts={data.posts}/>}</div></div>;
}
