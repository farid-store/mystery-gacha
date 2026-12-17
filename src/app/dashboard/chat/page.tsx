"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSupportStaff } from "@/lib/auth/useSupportStaff";
import { apiFetch, formatDate } from "@/lib/api";

type Attachment = { id: string; name: string; contentType: string; size: number };
type Chat = { id: string; userName: string; userEmail?: string|null; userId?: string|null; status: string; lastMessage: string; messageCount: number; adminUnread: boolean; updatedAt: string; createdAt: string; assignedAdminUid?: string|null; assignedAdminName?: string|null; typingUserUntil?: number; convertedTicketId?: string };
type Admin = { uid: string; name: string };
type Message = { id: string; sender: string; message: string; createdAt: string; readAt?: string|null; attachment?: Attachment|null };

export default function AdminLiveChatPage() {
  const a = useSupportStaff(), user = a.status === "staff" ? a.user : null;
  const [items,setItems]=useState<Chat[]>([]), [admins,setAdmins]=useState<Admin[]>([]);
  const [selected,setSelected]=useState(""), [messages,setMessages]=useState<Message[]>([]);
  const [draft,setDraft]=useState(""), [file,setFile]=useState<File|null>(null);
  const [busy,setBusy]=useState(false), [status,setStatus]=useState("open");
  const [assigned,setAssigned]=useState(""), [memberTyping,setMemberTyping]=useState(false);
  const [attachmentUrls,setAttachmentUrls]=useState<Record<string,string>>({});
  const [notice,setNotice]=useState("");

  const load=useCallback(async()=>{
    if(!user)return;
    const d=await apiFetch<{items:Chat[];admins:Admin[]}>(user,"/api/admin/chat");
    setItems(d.items); setAdmins(d.admins ?? []);
  },[user]);
  const loadThread=useCallback(async(id:string,syncControls=false)=>{
    if(!user||!id)return;
    const d=await apiFetch<{chat:Chat;messages:Message[]}>(user,"/api/admin/chat/"+encodeURIComponent(id));
    setMessages(d.messages); if(syncControls){setStatus(d.chat.status);setAssigned(d.chat.assignedAdminUid ?? "");}
    setMemberTyping(Number(d.chat.typingUserUntil ?? 0)>Date.now());
  },[user]);

  useEffect(()=>{if(!user)return;void load().catch(()=>{});const t=window.setInterval(()=>void load().catch(()=>{}),5000);return()=>window.clearInterval(t);},[user,load]);
  useEffect(()=>{if(!user)return;const beat=()=>apiFetch(user,"/api/admin/chat/presence",{method:"POST",body:JSON.stringify({})}).catch(()=>{});void beat();const t=window.setInterval(beat,15000);return()=>window.clearInterval(t);},[user]);
  useEffect(()=>{if(!selected)return;void loadThread(selected,true).catch(()=>{});const t=window.setInterval(()=>void loadThread(selected,false).catch(()=>{}),2500);return()=>window.clearInterval(t);},[selected,loadThread]);
  useEffect(()=>{
    if(!selected||!user||!draft.trim())return;
    const ping=()=>apiFetch(user,"/api/chat/"+encodeURIComponent(selected)+"/typing",{method:"POST",body:JSON.stringify({typing:true})}).catch(()=>{});
    void ping();const t=window.setInterval(ping,2500);
    return()=>{window.clearInterval(t);void apiFetch(user,"/api/chat/"+encodeURIComponent(selected)+"/typing",{method:"POST",body:JSON.stringify({typing:false})}).catch(()=>{});};
  },[selected,user,draft]);
  useEffect(()=>{
    if(!selected||!user)return;let active=true;const urls:Record<string,string>={};
    const fetchFiles=async()=>{for(const m of messages){if(!m.attachment||urls[m.attachment.id])continue;try{const token=await user.getIdToken();const r=await fetch("/api/chat/"+encodeURIComponent(selected)+"/attachments/"+encodeURIComponent(m.attachment.id),{headers:{Authorization:"Bearer "+token}});if(r.ok)urls[m.attachment.id]=URL.createObjectURL(await r.blob());}catch{}}
      if(active)setAttachmentUrls(old=>({...old,...urls}));else Object.values(urls).forEach(URL.revokeObjectURL);};
    void fetchFiles();return()=>{active=false;Object.values(urls).forEach(URL.revokeObjectURL);};
  },[selected,user,messages]);

  async function submit(){
    const active = items.find(x=>x.id===selected);
    if(!user||!selected||busy||(!draft.trim()&&!file&&status===active?.status&&assigned===(active?.assignedAdminUid??"")))return;
    setBusy(true);setNotice("");
    try{
      let attachmentId="";
      if(file){const token=await user.getIdToken(),form=new FormData();form.set("file",file);const r=await fetch("/api/chat/"+encodeURIComponent(selected)+"/attachments",{method:"POST",headers:{Authorization:"Bearer "+token},body:form});if(!r.ok)throw new Error(await r.text());attachmentId=(await r.json()).attachment.id;}
      await apiFetch(user,"/api/admin/chat/"+encodeURIComponent(selected),{method:"POST",body:JSON.stringify({message:draft.trim(),status,...(assigned!==undefined?{assignedAdminUid:assigned}:{}),...(attachmentId?{attachmentId}:{})})});
      setDraft("");setFile(null);await Promise.all([load(),loadThread(selected,true)]);
    }catch(e){setNotice((e as Error).message);}finally{setBusy(false);}
  }
  async function convert(){
    if(!user||!selected||busy)return;setBusy(true);setNotice("");
    try{const d=await apiFetch<{ticketId:string}>(user,"/api/admin/chat/"+encodeURIComponent(selected)+"/convert",{method:"POST",body:JSON.stringify({})});setNotice("Percakapan berhasil dikonversi menjadi tiket #"+d.ticketId);await Promise.all([load(),loadThread(selected)]);}
    catch(e){setNotice((e as Error).message);}finally{setBusy(false);}
  }

  if(a.status==="loading")return <div className="skeleton" style={{height:260}}/>;
  if(a.status!=="staff")return <p className="muted">Akses moderator diperlukan.</p>;
  const current=items.find(x=>x.id===selected);
  return <div className="stack">
    <div className="row space"><div><span className="gb-eyebrow">CUSTOMER CARE</span><h1>Live Chat</h1><p className="small">Percakapan langsung dengan member dan pengunjung website.</p></div><Link href={a.isAdmin ? "/dashboard" : "/moderator"} className="btn btn-sm">← Kembali</Link></div>
    <div className="grid"><div className="stat"><b>{items.length}</b><span>Total percakapan</span></div><div className="stat"><b>{items.filter(x=>x.status!=="closed").length}</b><span>Masih terbuka</span></div><div className="stat"><b>{items.filter(x=>x.adminUnread).length}</b><span>Pesan belum dibaca</span></div></div>
    <div className="gb-chat-admin-grid">
      <section className="card stack"><div className="row space"><b>Antrean chat</b><button className="btn btn-sm" onClick={()=>void load()}>Muat ulang</button></div>
        {items.length===0?<p className="muted">Belum ada percakapan.</p>:items.map(x=><button type="button" key={x.id} className={"gb-ticket-row "+(selected===x.id?"is-selected":"")} onClick={()=>setSelected(x.id)}><span><b>{x.userName}</b><small>{x.userEmail||(x.userId?"Member":"Pengunjung")}</small><small>{x.status==="closed"?"Ditutup":"Terbuka"} · {formatDate(x.updatedAt)}{x.adminUnread?" · BARU":""}</small><small>{x.assignedAdminName?"Ditangani: "+x.assignedAdminName:"Belum di-assign"} · {x.lastMessage}</small></span></button>)}
      </section>
      <section className="card stack">
        {!current?<div className="gb-empty"><p>Pilih percakapan untuk mulai membalas.</p></div>:<>
          <div className="row space"><div><b>{current.userName}</b><p className="small">{current.userEmail||(current.userId?"Member terdaftar":"Pengunjung")}</p></div><span className="badge">{current.status==="closed"?"Ditutup":"Terbuka"}</span></div>
          <div className="gb-ticket-thread">{messages.map(m=><article key={m.id} className={"gb-ticket-message "+(m.sender==="admin"?"from-admin":"from-user")}><div className="row space"><b>{m.sender==="admin"?"Admin":"Pengguna"}</b><small>{formatDate(m.createdAt)}</small></div>{m.attachment&&attachmentUrls[m.attachment.id]&&<a href={attachmentUrls[m.attachment.id]} target="_blank" rel="noreferrer"><img className="gb-chat-image" src={attachmentUrls[m.attachment.id]} alt={m.attachment.name}/></a>}<p>{m.message}</p>{m.sender==="admin"&&<small>{m.readAt?"Dibaca pengguna":"Terkirim"}</small>}</article>)}</div>
          {memberTyping&&<p className="gb-chat-typing">Pengguna sedang mengetik…</p>}
          <label className="field">Assign ke admin<select value={assigned} onChange={e=>setAssigned(e.target.value)}><option value="">Belum ditentukan</option>{admins.map(x=><option key={x.uid} value={x.uid}>{x.name}</option>)}</select></label>
          <label className="field">Status<select value={status} onChange={e=>setStatus(e.target.value)}><option value="open">Terbuka</option><option value="closed">Ditutup</option></select></label>
          <label className="field">Balasan<textarea rows={3} maxLength={2000} value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Tulis balasan untuk pengguna..."/></label>
          <div className="row space gb-chat-admin-actions"><label className="gb-chat-upload"><span>+ Lampirkan gambar</span><input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={e=>setFile(e.target.files?.[0]??null)}/></label>{file&&<small>{file.name} <button type="button" onClick={()=>setFile(null)}>Batal</button></small>}</div>
          <button className="btn btn-primary" disabled={busy||(!draft.trim()&&!file&&status===current.status&&assigned===(current.assignedAdminUid??""))}>{busy?"Memproses...":"Kirim / Simpan perubahan"}</button>
          {current.userId&&!current.convertedTicketId&&<button type="button" className="btn btn-outline" disabled={busy} onClick={()=>void convert()}>Konversi menjadi Ticket Support</button>}
          {current.convertedTicketId&&<Link className="btn btn-outline" href={"/dashboard/support"}>Sudah menjadi tiket · {current.convertedTicketId}</Link>}
          {notice&&<p className="gb-chat-notice">{notice}</p>}
        </>}
      </section>
    </div>
  </div>;
}
