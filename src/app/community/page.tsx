"use client";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";
import Link from "next/link";

type Post = { id: string; body: string; type: string; createdAt: string; likeCount: number; commentCount: number; liked: boolean; authorUid: string; author: { nickname: string; username: string }; comments: { id: string; body: string; nickname: string }[] };
export default function CommunityPage() {
  const { user, login } = useAuth();
  const [items, setItems] = useState<Post[]>([]), [body, setBody] = useState(""), [type, setType] = useState("post"), [busy, setBusy] = useState(false), [comment, setComment] = useState<Record<string,string>>({});
  const load = useCallback(async () => { if (!user) return; const d = await apiFetch<{items:Post[]}>(user,"/api/community/posts"); setItems(d.items); }, [user]);
  useEffect(()=>{ void load().catch(()=>{}); },[load]);
  async function publish(){ if(!user || !body.trim() || busy) return; setBusy(true); try { await apiFetch(user,"/api/community/posts",{method:"POST",body:JSON.stringify({body,type})}); setBody(""); await load(); } finally { setBusy(false); } }
  async function like(p:Post){ if(!user) return; if(p.liked) await apiFetch(user,"/api/community/posts/"+p.id,{method:"DELETE",body:JSON.stringify({})}); else await apiFetch(user,"/api/community/posts/"+p.id,{method:"POST",body:JSON.stringify({action:"like"})}); await load(); }
  async function commentPost(p:Post){ if(!user || !comment[p.id]?.trim()) return; await apiFetch(user,"/api/community/posts/"+p.id,{method:"POST",body:JSON.stringify({action:"comment",body:comment[p.id]})}); setComment({...comment,[p.id]:""}); await load(); }
  return <div className="gb-page community-page">
    <header className="gb-pagehead"><span className="gb-eyebrow">Mystery Gacha</span><h1>Community Hub</h1><p>Berbagi ide, berdiskusi, dan belajar bersama komunitas trading.</p><Link className="gb-link" href="/community/settings">Pengaturan profil & privasi →</Link></header>
    {!user ? <div className="gb-panel"><p>Masuk untuk bergabung dengan komunitas.</p><button className="btn btn-primary" onClick={login}>Masuk</button></div> : <>
      <section className="gb-panel community-composer">
        <div className="gb-panel-head"><b>Buat postingan</b><span className="gb-muted">Teks · maksimal 3 gambar menyusul</span></div>
        <select value={type} onChange={e=>setType(e.target.value)}><option value="post">Postingan</option><option value="setup">Trading Setup</option><option value="discussion">Diskusi</option><option value="article">Artikel</option></select>
        <textarea value={body} onChange={e=>setBody(e.target.value)} maxLength={3000} rows={4} placeholder="Apa yang ingin kamu bagikan dengan komunitas?" />
        <div className="row space"><span className="gb-muted">{body.length}/3000</span><button className="btn btn-primary" disabled={busy || !body.trim()} onClick={()=>void publish()}>{busy?"Menerbitkan…":"Terbitkan"}</button></div>
      </section>
      <section className="community-feed">{items.map(p=><article className="gb-panel community-post" key={p.id}>
        <div className="gb-panel-head"><div><b>{p.author.nickname}</b><div className="gb-muted">{p.author.username ? "@"+p.author.username+" · " : ""}{p.type}</div></div><span className="gb-muted">{new Date(p.createdAt).toLocaleDateString("id-ID")}</span></div>
        <p className="community-post-body">{p.body}</p>
        <div className="row space"><button className="btn btn-ghost btn-sm" onClick={()=>void like(p)}>{p.liked?"♥ Disukai":"♡ Suka"} · {p.likeCount}</button><span className="gb-muted">{p.commentCount} komentar</span><button className="btn btn-ghost btn-sm" onClick={()=>void navigator.clipboard.writeText(location.origin+"/community?post="+p.id)}>Bagikan</button></div>
        {p.comments.map(c=><div className="community-comment" key={c.id}><b>{c.nickname}</b><span>{c.body}</span></div>)}
        <div className="row"><input value={comment[p.id]??""} onChange={e=>setComment({...comment,[p.id]:e.target.value})} maxLength={1000} placeholder="Tulis komentar…" /><button className="btn btn-outline btn-sm" onClick={()=>void commentPost(p)}>Kirim</button></div>
      </article>)}{items.length===0&&<div className="gb-empty">Belum ada postingan. Jadilah yang pertama berbagi.</div>}</section>
    </>}
  </div>;
}
