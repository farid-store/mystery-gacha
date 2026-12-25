"use client";

import { useDialogs } from "@/components/Dialogs";import { useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";
import CommunityImage from "@/components/CommunityImage";

type CommentItem={id:string;body:string;nickname:string};
type ProfilePost={id:string;body:string;type:string;createdAt:string;likeCount:number;commentCount:number;liked:boolean;imageKeys:string[];comments:CommentItem[]};
export default function CommunityProfileFeed({initialPosts}:{initialPosts:ProfilePost[]}) {
  const dialogs = useDialogs();
 const {user}=useAuth(); const [posts,setPosts]=useState(initialPosts); const [drafts,setDrafts]=useState<Record<string,string>>({});
 async function like(p:ProfilePost){
  if(!user)return;
  const next=!p.liked;
  setPosts(old=>old.map(x=>x.id===p.id?{...x,liked:next,likeCount:Math.max(0,x.likeCount+(next?1:-1))}:x));
  try { await apiFetch(user,"/api/community/posts/"+p.id,{method:next?"POST":"DELETE",body:JSON.stringify(next?{action:"like"}:{})}); }
  catch { setPosts(old=>old.map(x=>x.id===p.id?{...x,liked:p.liked,likeCount:p.likeCount}:x)); }
 }
 async function comment(p:ProfilePost){
  const body=(drafts[p.id]??"").trim(); if(!user||!body)return;
  const result=await apiFetch<{id:string}>(user,"/api/community/posts/"+p.id,{method:"POST",body:JSON.stringify({action:"comment",body})});
  setPosts(old=>old.map(x=>x.id===p.id?{...x,commentCount:x.commentCount+1,comments:[...x.comments,{id:result.id,body,nickname:user.displayName||"Anda"}]}:x));
  setDrafts(old=>({...old,[p.id]:""}));
 }
 async function share(p:ProfilePost){
  if(!user)return;
  await apiFetch(user,"/api/community/posts",{method:"POST",body:JSON.stringify({sharePostId:p.id})});
  await dialogs.alert("Postingan berhasil dibagikan ke beranda Anda.",{title:"Postingan dibagikan"});
 }
 return <section className="community-profile-feed">{posts.map(p=><article className="community-profile-post" key={p.id}>
  <div className="community-profile-post-head"><span className="community-profile-post-mark">{(p.type==="setup"?"S":p.type==="discussion"?"D":p.type==="article"?"A":"P")}</span><div><b>{p.type==="setup"?"Trading Setup":p.type==="discussion"?"Diskusi":p.type==="article"?"Artikel":"Postingan"}</b><small>{p.createdAt?new Date(p.createdAt).toLocaleString("id-ID",{dateStyle:"medium",timeStyle:"short"}):""}</small></div></div>
  {p.body&&<p className="community-profile-post-body">{p.body}</p>}
  {p.imageKeys?.length>0&&<div className={"community-post-images-v2 count-"+p.imageKeys.length}>{p.imageKeys.map((key,i)=><CommunityImage key={key} imageKey={key} alt={"Lampiran postingan "+(i+1)}/>)}</div>}
  <div className="community-profile-post-stats"><span>{p.likeCount} suka</span><span>{p.commentCount} komentar</span></div>
  <div className="community-profile-post-actions"><button className={p.liked?"is-liked":""} onClick={()=>void like(p)}>{p.liked?"♥ Disukai":"♡ Suka"}</button><button onClick={()=>document.getElementById("profile-comment-"+p.id)?.focus()}>◯ Komentar</button><button onClick={()=>void share(p)}>↗ Bagikan</button><button onClick={()=>void navigator.clipboard.writeText(location.origin+"/community?post="+p.id)}>Salin tautan</button></div>
  <div className="community-profile-comments">{p.comments.map(c=><div key={c.id}><b>{c.nickname}</b><p>{c.body}</p></div>)}</div>
  <div className="community-profile-comment-box"><input id={"profile-comment-"+p.id} value={drafts[p.id]??""} onChange={e=>setDrafts(old=>({...old,[p.id]:e.target.value}))} maxLength={1000} placeholder="Tulis komentar..."/><button disabled={!drafts[p.id]?.trim()} onClick={()=>void comment(p)}>Kirim</button></div>
 </article>)}{posts.length===0&&<div className="gb-empty">Belum ada postingan.</div>}</section>;
}
