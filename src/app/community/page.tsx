"use client";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";
import Link from "next/link";
import CommunityImage from "@/components/CommunityImage";

type Post = { id: string; body: string; type: string; createdAt: string; likeCount: number; commentCount: number; liked: boolean; authorUid: string; imageKeys:string[]; author: { nickname: string; username: string }; comments: { id: string; body: string; nickname: string; replies: { id:string; body:string; nickname:string }[] }[] };
export default function CommunityPage() {
  const { user, login } = useAuth();
  const [items, setItems] = useState<Post[]>([]), [body, setBody] = useState(""), [type, setType] = useState("post"), [busy, setBusy] = useState(false), [comment, setComment] = useState<Record<string,string>>({}), [reply, setReply] = useState<Record<string,string>>({}), [files,setFiles]=useState<File[]>([]);
  const load = useCallback(async () => { if (!user) return; const d = await apiFetch<{items:Post[]}>(user,"/api/community/posts"); setItems(d.items); }, [user]);
  useEffect(()=>{ void load().catch(()=>{}); },[load]);
  function chooseFiles(list:FileList|null){const chosen=Array.from(list??[]);if(chosen.length>3){alert("Maksimal 3 gambar per postingan.");return;}if(chosen.some(f=>!["image/jpeg","image/png","image/webp"].includes(f.type)||f.size>2*1024*1024)){alert("Gunakan WebP, JPEG, atau PNG. Maksimal 2 MB per gambar.");return;}setFiles(chosen);}
  async function publish(){ if(!user || (!body.trim()&&!files.length) || busy) return; setBusy(true); try { let imageKeys:string[]=[]; if(files.length){const token=await user.getIdToken();const form=new FormData();files.forEach(f=>form.append("files",f));const res=await fetch("/api/community/media/upload",{method:"POST",headers:{Authorization:`Bearer ${token}`},body:form});if(!res.ok)throw new Error(await res.text());imageKeys=(await res.json()).images;} await apiFetch(user,"/api/community/posts",{method:"POST",body:JSON.stringify({body,type,imageKeys})}); setBody("");setFiles([]); await load(); } finally { setBusy(false); } }
  async function like(p:Post){ if(!user) return; if(p.liked) await apiFetch(user,"/api/community/posts/"+p.id,{method:"DELETE",body:JSON.stringify({})}); else await apiFetch(user,"/api/community/posts/"+p.id,{method:"POST",body:JSON.stringify({action:"like"})}); await load(); }
  async function commentPost(p:Post){ if(!user || !comment[p.id]?.trim()) return; await apiFetch(user,"/api/community/posts/"+p.id,{method:"POST",body:JSON.stringify({action:"comment",body:comment[p.id]})}); setComment({...comment,[p.id]:""}); await load(); }
  async function replyComment(p:Post,c:{id:string}){const key=p.id+":"+c.id;if(!user||!reply[key]?.trim())return;await apiFetch(user,"/api/community/posts/"+p.id,{method:"POST",body:JSON.stringify({action:"reply",commentId:c.id,body:reply[key]})});setReply({...reply,[key]:""});await load();}
  async function reportContent(targetType:"post"|"comment",postId:string,commentId?:string){if(!user)return;const detail=window.prompt("Jelaskan alasan laporan (maksimal 500 karakter):");if(detail===null||!detail.trim())return;const ok=window.confirm("Kirim laporan ini ke tim moderasi?");if(!ok)return;await apiFetch(user,"/api/community/reports",{method:"POST",body:JSON.stringify({targetType,postId,commentId,reason:"other",detail})});window.alert("Laporan terkirim. Terima kasih sudah membantu menjaga komunitas.");}
  return <div className="gb-page community-page">
    <header className="gb-pagehead"><span className="gb-eyebrow">Mystery Gacha</span><h1>Community Hub</h1><p>Berbagi ide, berdiskusi, dan belajar bersama komunitas trading.</p><div className="row"><Link className="gb-link" href="/community/discover">Temukan member →</Link><Link className="gb-link" href="/community/settings">Pengaturan profil & privasi →</Link><Link className="gb-link" href="/community/requests">Permintaan follow →</Link></div></header>
    {!user ? <div className="gb-panel"><p>Masuk untuk bergabung dengan komunitas.</p><button className="btn btn-primary" onClick={login}>Masuk</button></div> : <>
      <section className="gb-panel community-composer">
        <div className="gb-panel-head"><b>Buat postingan</b><span className="gb-muted">Maksimal 3 gambar · 2 MB/gambar</span></div>
        <select value={type} onChange={e=>setType(e.target.value)}><option value="post">Postingan</option><option value="setup">Trading Setup</option><option value="discussion">Diskusi</option><option value="article">Artikel</option></select>
        <textarea value={body} onChange={e=>setBody(e.target.value)} maxLength={3000} rows={4} placeholder="Apa yang ingin kamu bagikan dengan komunitas?" />
        <label className="field">Lampirkan gambar (WebP/JPEG/PNG)<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={e=>chooseFiles(e.target.files)}/></label>
        {files.length>0&&<div className="community-image-preview">{files.map((f,i)=><div key={i}><img src={URL.createObjectURL(f)} alt={f.name}/><button type="button" className="btn btn-ghost btn-sm" onClick={()=>setFiles(old=>old.filter((_,n)=>n!==i))}>Hapus</button></div>)}</div>}
        <div className="row space"><span className="gb-muted">{body.length}/3000 · {files.length}/3 gambar</span><button className="btn btn-primary" disabled={busy || (!body.trim()&&!files.length)} onClick={()=>void publish()}>{busy?"Menerbitkan…":"Terbitkan"}</button></div>
      </section>
      <section className="community-feed">{items.map(p=><article className="gb-panel community-post" key={p.id}>
        <div className="gb-panel-head"><div><Link href={"/community/u/"+p.author.username} className="gb-link"><b>{p.author.nickname}</b></Link><div className="gb-muted">{p.author.username ? "@"+p.author.username+" · " : ""}{p.type}</div></div><span className="gb-muted">{new Date(p.createdAt).toLocaleDateString("id-ID")}</span></div>
        <p className="community-post-body">{p.body}</p>
        {p.imageKeys?.length>0&&<div className="community-post-images">{p.imageKeys.map((key,i)=><CommunityImage key={key} imageKey={key} alt={"Lampiran postingan "+(i+1)}/>)}</div>}
        <div className="row space"><button className="btn btn-ghost btn-sm" onClick={()=>void like(p)}>{p.liked?"♥ Disukai":"♡ Suka"} · {p.likeCount}</button><span className="gb-muted">{p.commentCount} komentar</span><button className="btn btn-ghost btn-sm" onClick={()=>void reportContent("post",p.id)}>Laporkan</button><button className="btn btn-ghost btn-sm" onClick={()=>void navigator.clipboard.writeText(location.origin+"/community?post="+p.id)}>Bagikan</button></div>
        {p.comments.map(c=><div className="community-comment" key={c.id}><b>{c.nickname}</b><span>{c.body}</span><button className="btn btn-ghost btn-sm" onClick={()=>void reportContent("comment",p.id,c.id)}>Laporkan komentar</button><div className="community-replies">{c.replies.map(r=><div className="community-comment community-reply" key={r.id}><b>{r.nickname}</b><span>{r.body}</span></div>)}</div><div className="row"><input value={reply[p.id+":"+c.id]??""} onChange={e=>setReply({...reply,[p.id+":"+c.id]:e.target.value})} maxLength={1000} placeholder="Balas komentar…"/><button className="btn btn-ghost btn-sm" onClick={()=>void replyComment(p,c)}>Balas</button></div></div>)}
        <div className="row"><input value={comment[p.id]??""} onChange={e=>setComment({...comment,[p.id]:e.target.value})} maxLength={1000} placeholder="Tulis komentar…"/><button className="btn btn-outline btn-sm" onClick={()=>void commentPost(p)}>Kirim</button></div>
      </article>)}{items.length===0&&<div className="gb-empty">Belum ada postingan. Jadilah yang pertama berbagi.</div>}</section>
    </>}
  </div>;
}
