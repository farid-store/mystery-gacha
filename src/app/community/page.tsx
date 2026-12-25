"use client";

import { useDialogs } from "@/components/Dialogs";import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";
import Link from "next/link";
import CommunityImage from "@/components/CommunityImage";
import { Icon } from "@/components/Icon";
import CommunityNavigation from "@/components/CommunityNavigation";

type Post = { id: string; body: string; type: string; createdAt: string; likeCount: number; commentCount: number; liked: boolean; authorUid: string; imageKeys:string[]; sharedPost?: {id:string;body:string;type:string;imageKeys:string[];author:{nickname:string;username:string}}; author: { nickname: string; username: string }; comments: { id: string; body: string; nickname: string; replies: { id:string; body:string; nickname:string }[] }[] };
export default function CommunityPage() {
  const dialogs = useDialogs();
  const { user, login } = useAuth();
  const [items, setItems] = useState<Post[]>([]), [body, setBody] = useState(""), [type, setType] = useState("post"), [busy, setBusy] = useState(false), [comment, setComment] = useState<Record<string,string>>({}), [reply, setReply] = useState<Record<string,string>>({}), [files,setFiles]=useState<File[]>([]), [editingId,setEditingId]=useState<string|null>(null), [editBody,setEditBody]=useState(""), [editType,setEditType]=useState("post");
  const load = useCallback(async () => { if (!user) return; const d = await apiFetch<{items:Post[]}>(user,"/api/community/posts"); setItems(d.items); }, [user]);
  useEffect(()=>{ void load().catch(()=>{}); },[load]);
  function chooseFiles(list:FileList|null){const chosen=Array.from(list??[]);if(chosen.length>3){void dialogs.alert("Maksimal 3 gambar per postingan.", {title:"Batas lampiran"});return;}if(chosen.some(f=>!["image/jpeg","image/png","image/webp"].includes(f.type)||f.size>2*1024*1024)){void dialogs.alert("Gunakan WebP, JPEG, atau PNG. Maksimal 2 MB per gambar.", {title:"Format lampiran tidak valid"});return;}setFiles(chosen);}
  async function publish(){ if(!user || (!body.trim()&&!files.length) || busy) return; setBusy(true); try { let imageKeys:string[]=[]; if(files.length){const token=await user.getIdToken();const form=new FormData();files.forEach(f=>form.append("files",f));const res=await fetch("/api/community/media/upload",{method:"POST",headers:{Authorization:`Bearer ${token}`},body:form});if(!res.ok)throw new Error(await res.text());imageKeys=(await res.json()).images;} await apiFetch(user,"/api/community/posts",{method:"POST",body:JSON.stringify({body,type,imageKeys})}); setBody("");setFiles([]); await load(); } finally { setBusy(false); } }
  function beginEdit(p:Post){setEditingId(p.id);setEditBody(p.body);setEditType(p.type);}
  async function saveEdit(p:Post){if(!user||!editBody.trim()||busy)return;setBusy(true);try{await apiFetch(user,"/api/community/posts/"+p.id,{method:"PUT",body:JSON.stringify({body:editBody,type:editType})});setEditingId(null);await load();}finally{setBusy(false);}}
  async function repost(p:Post){if(!user||busy)return;setBusy(true);try{await apiFetch(user,"/api/community/posts",{method:"POST",body:JSON.stringify({sharePostId:p.id})});await load();}finally{setBusy(false);}}
  async function like(p:Post){ if(!user) return; if(p.liked) await apiFetch(user,"/api/community/posts/"+p.id,{method:"DELETE",body:JSON.stringify({})}); else await apiFetch(user,"/api/community/posts/"+p.id,{method:"POST",body:JSON.stringify({action:"like"})}); await load(); }
  async function commentPost(p:Post){ if(!user || !comment[p.id]?.trim()) return; await apiFetch(user,"/api/community/posts/"+p.id,{method:"POST",body:JSON.stringify({action:"comment",body:comment[p.id]})}); setComment({...comment,[p.id]:""}); await load(); }
  async function replyComment(p:Post,c:{id:string}){const key=p.id+":"+c.id;if(!user||!reply[key]?.trim())return;await apiFetch(user,"/api/community/posts/"+p.id,{method:"POST",body:JSON.stringify({action:"reply",commentId:c.id,body:reply[key]})});setReply({...reply,[key]:""});await load();}
  async function reportContent(targetType:"post"|"comment",postId:string,commentId?:string){if(!user)return;const detail=await dialogs.prompt("Jelaskan alasan laporan (maksimal 500 karakter):",{title:"Laporkan konten",placeholder:"Alasan laporan",required:true,maxLength:500});if(detail===null||!detail.trim())return;const ok=await dialogs.confirm("Kirim laporan ini ke tim moderasi?",{title:"Konfirmasi laporan",confirmLabel:"Kirim laporan"});if(!ok)return;await apiFetch(user,"/api/community/reports",{method:"POST",body:JSON.stringify({targetType,postId,commentId,reason:"other",detail})});await dialogs.alert("Laporan terkirim. Terima kasih sudah membantu menjaga komunitas.",{title:"Laporan terkirim"});}
  return <div className="community-shell">
    <div className="community-topline"><div className="community-brand"><span className="community-brand-mark">GB</span><div><b>Community</b><small>Golden Break Capital</small></div></div></div>
    <CommunityNavigation active="feed" />
    <div className="community-layout">
      <aside className="community-left">
        <div className="community-nav-card">
          <div className="community-nav-title">MENU KOMUNITAS</div>
          <Link className="community-nav-item active" href="/community"><Icon name="home" size={19}/> <span>Beranda</span></Link>
          <Link className="community-nav-item" href="/community/discover"><Icon name="search" size={19}/> <span>Temukan trader</span></Link>
          <Link className="community-nav-item" href="/community/requests"><Icon name="users" size={19}/> <span>Koneksi & permintaan</span></Link>
          <Link className="community-nav-item" href="/community/messages"><Icon name="message-circle" size={19}/> <span>Pesan</span></Link>
          <Link className="community-nav-item" href="/community/profile"><Icon name="user" size={19}/> <span>Profil saya</span></Link>
          <Link className="community-nav-item" href="/community/settings"><Icon name="sliders" size={19}/> <span>Pengaturan sosial</span></Link>
          <div className="community-nav-divider"/>
          <Link className="community-nav-item" href="/"><Icon name="home" size={19}/> <span>Kembali ke website</span></Link>
        </div>
        <div className="community-side-note"><span className="community-online-dot"/> <b>Ruang berbagi trader</b><p>Diskusi, ide, dan perjalanan trading dalam satu tempat.</p></div>
      </aside>
      <main className="community-main">
        <header className="community-heading"><div><span className="community-eyebrow">GOLDEN BREAK COMMUNITY</span><h1>Community Hub</h1><p>Tempat berbagi insight, setup, dan perjalanan trading.</p></div></header>
        {!user ? <section className="community-login-card"><div className="community-login-icon"><Icon name="users" size={28}/></div><h2>Gabung dalam percakapan</h2><p>Masuk untuk berbagi insight dan terhubung dengan komunitas.</p><button className="btn btn-primary" onClick={login}>Masuk ke akun</button></section> : <>
          <section className="community-composer-v2">
            <div className="community-composer-head"><div className="community-avatar-placeholder"><Icon name="user" size={20}/></div><div><b>Apa yang sedang kamu pikirkan?</b><span>Bagikan insight atau cerita trading-mu.</span></div></div>
            <div className="community-composer-fields">
              <select aria-label="Jenis postingan" value={type} onChange={e=>setType(e.target.value)}><option value="post">Postingan umum</option><option value="setup">Trading Setup</option><option value="discussion">Diskusi</option><option value="article">Artikel</option></select>
              <textarea value={body} onChange={e=>setBody(e.target.value)} maxLength={3000} rows={3} placeholder="Tulis sesuatu untuk komunitas..." />
              {files.length>0&&<div className="community-image-preview">{files.map((f,i)=><div key={i}><img src={URL.createObjectURL(f)} alt={f.name}/><button type="button" className="btn btn-ghost btn-sm" onClick={()=>setFiles(old=>old.filter((_,n)=>n!==i))}>Hapus</button></div>)}</div>}
            </div>
            <div className="community-composer-footer"><label className="community-add-media"><Icon name="image" size={18}/> Tambah foto<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={e=>chooseFiles(e.target.files)}/></label><span className="community-compose-hint">{body.length}/3000 · {files.length}/3 gambar</span><button className="btn btn-primary" disabled={busy || (!body.trim()&&!files.length)} onClick={()=>void publish()}>{busy?"Menerbitkan…":"Terbitkan"}</button></div>
            <div className="community-upload-note">WebP, JPEG, PNG · Maksimal 3 gambar · 2 MB per gambar</div>
          </section>
          <div className="community-feed-heading"><div><h2>Feed komunitas</h2><p>Postingan terbaru dari para member</p></div><span><i/> Terbaru</span></div>
          <section className="community-feed">{items.map(p=><article className="community-post-v2" key={p.id}>
            <div className="community-post-top"><div className="community-author-avatar">{(p.author.nickname||"M").slice(0,1).toUpperCase()}</div><div className="community-author-meta"><Link href={"/community/u/"+p.author.username}><b>{p.author.nickname}</b></Link><span>{p.author.username?"@"+p.author.username+" · ":""}{new Date(p.createdAt).toLocaleString("id-ID",{dateStyle:"medium",timeStyle:"short"})}</span></div><span className="community-type-pill">{p.type==="setup"?"Trading Setup":p.type==="discussion"?"Diskusi":p.type==="article"?"Artikel":"Postingan"}</span><div className="community-post-menu">{p.authorUid===user?.uid&&<button className="community-post-more" aria-label="Edit postingan" onClick={()=>beginEdit(p)}>Edit</button>}<button className="community-post-more" aria-label="Laporkan postingan" onClick={()=>void reportContent("post",p.id)}>•••</button></div></div>
            {editingId===p.id?<div className="community-edit-box"><select value={editType} onChange={e=>setEditType(e.target.value)}><option value="post">Postingan umum</option><option value="setup">Trading Setup</option><option value="discussion">Diskusi</option><option value="article">Artikel</option></select><textarea value={editBody} onChange={e=>setEditBody(e.target.value)} maxLength={3000} rows={4}/><div className="row"><button className="btn btn-primary btn-sm" disabled={busy||!editBody.trim()} onClick={()=>void saveEdit(p)}>Simpan</button><button className="btn btn-ghost btn-sm" onClick={()=>setEditingId(null)}>Batal</button></div></div>:<>{p.body&&<p className="community-post-body-v2">{p.body}</p>}</>}
            {p.imageKeys?.length>0&&<div className={"community-post-images-v2 count-"+p.imageKeys.length}>{p.imageKeys.map((key,i)=><CommunityImage key={key} imageKey={key} alt={"Lampiran postingan "+(i+1)}/>)}</div>}
            {p.sharedPost&&<div className="community-shared-card"><small>POSTINGAN YANG DIBAGIKAN</small><b>{p.sharedPost.author.nickname} · @{p.sharedPost.author.username}</b><p>{p.sharedPost.body}</p>{p.sharedPost.imageKeys?.length>0&&<div className="community-post-images-v2">{p.sharedPost.imageKeys.map((key,i)=><CommunityImage key={key} imageKey={key} alt={"Gambar postingan yang dibagikan "+(i+1)}/>)}</div>}<Link href={"/community?post="+p.sharedPost.id}>Lihat postingan asli</Link></div>}<div className="community-post-stats"><span>{p.likeCount} suka</span><span>{p.commentCount} komentar</span></div>
            <div className="community-post-actions"><button onClick={()=>void like(p)} className={p.liked?"is-liked":""}><span>{p.liked?"♥":"♡"}</span> {p.liked?"Disukai":"Suka"}</button><button onClick={()=>document.getElementById("comment-"+p.id)?.focus()}><Icon name="message-circle" size={17}/> Komentar</button><button onClick={()=>void repost(p)} disabled={busy}><span aria-hidden="true">↻</span> Bagikan ke beranda</button><button onClick={()=>void navigator.clipboard.writeText(location.origin+"/community?post="+p.id)}><Icon name="share" size={17}/> Salin tautan</button></div>
            <div className="community-comments-v2">{p.comments.map(c=><div className="community-comment-v2" key={c.id}><div className="community-comment-avatar">{(c.nickname||"M").slice(0,1).toUpperCase()}</div><div className="community-comment-content"><b>{c.nickname}</b><p>{c.body}</p><div className="community-comment-tools"><button onClick={()=>void reportContent("comment",p.id,c.id)}>Laporkan</button></div>{c.replies.map(r=><div className="community-reply-v2" key={r.id}><b>{r.nickname}</b><p>{r.body}</p></div>)}<div className="community-reply-input"><input value={reply[p.id+":"+c.id]??""} onChange={e=>setReply({...reply,[p.id+":"+c.id]:e.target.value})} maxLength={1000} placeholder="Tulis balasan..."/><button onClick={()=>void replyComment(p,c)}>Balas</button></div></div></div>)}</div>
            <div className="community-comment-compose"><div className="community-comment-avatar self">M</div><div><input id={"comment-"+p.id} value={comment[p.id]??""} onChange={e=>setComment({...comment,[p.id]:e.target.value})} maxLength={1000} placeholder="Tulis komentar..."/><button onClick={()=>void commentPost(p)} disabled={!comment[p.id]?.trim()}>Kirim</button></div></div>
          </article>)}{items.length===0&&<div className="community-empty-v2"><div><Icon name="message-circle" size={28}/></div><h3>Belum ada postingan</h3><p>Jadilah yang pertama membagikan sesuatu kepada komunitas.</p></div>}</section>
        </>}
      </main>
      <aside className="community-right">
        <section className="community-right-card"><span className="community-right-kicker">COMMUNITY GUIDELINES</span><h3>Bangun ruang diskusi yang sehat.</h3><p>Bagikan pengalaman, hargai sudut pandang lain, dan jaga diskusi tetap konstruktif.</p><div className="community-guideline-row"><Icon name="check" size={16}/> Berbagi dengan sopan</div><div className="community-guideline-row"><Icon name="check" size={16}/> Hindari spam dan promosi menyesatkan</div><div className="community-guideline-row"><Icon name="check" size={16}/> Laporkan konten bermasalah</div></section>
        <section className="community-right-card community-help-card"><div className="community-help-icon"><Icon name="shield-check" size={21}/></div><b>Komunitas dijaga bersama</b><p>Postingan langsung tampil. Tim admin memantau laporan dan mengambil tindakan bila diperlukan.</p><Link href="/community/settings">Atur privasi akun <Icon name="arrow-right" size={14}/></Link></section>
        <div className="community-footer-links"><Link href="/community/settings">Privasi</Link><Link href="/support">Bantuan</Link><span>© Golden Break</span></div>
      </aside>
    </div>
  </div>;
}
