"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import CommunityNavigation from "@/components/CommunityNavigation";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";

type ChatData = { conversation:{id:string;status:string;requestDirection:"received"|"sent";other:{uid:string;nickname:string;username:string};requestSenderUid:string}; messages:{id:string;senderUid:string;body:string;createdAt:string}[] };
export default function CommunityChatPage() {
  const { id } = useParams<{id:string}>(), { user, login } = useAuth(), router = useRouter();
  const [data,setData] = useState<ChatData|null>(null), [draft,setDraft] = useState(""), [busy,setBusy] = useState(false), [error,setError] = useState("");
  const load = useCallback(async () => {
    if (!user || !id) return;
    const result = await apiFetch<ChatData>(user,"/api/community/messages/"+encodeURIComponent(id));
    setData(result);
    await apiFetch(user,"/api/community/messages/"+encodeURIComponent(id),{method:"POST",body:JSON.stringify({action:"read"})});
  },[user,id]);
  useEffect(()=>{ if(!user)return; void load().catch(e=>setError(e.message)); const timer=window.setInterval(()=>void load().catch(()=>{}),5000); return()=>window.clearInterval(timer); },[user,load]);
  async function send(e:FormEvent){e.preventDefault();if(!user||!data||!draft.trim()||busy||data.conversation.status==="pending"&&data.conversation.requestDirection==="received")return;setBusy(true);setError("");try{await apiFetch(user,"/api/community/messages",{method:"POST",body:JSON.stringify({recipientUid:data.conversation.other.uid,body:draft.trim()})});setDraft("");await load();}catch(err){setError(err instanceof Error?err.message:"Pesan gagal dikirim.");}finally{setBusy(false);}}
  async function decide(action:"accept"|"reject"){if(!user)return;setBusy(true);try{await apiFetch(user,"/api/community/messages/"+encodeURIComponent(id),{method:"POST",body:JSON.stringify({action})});if(action==="reject")router.replace("/community/messages");else await load();}catch(e){setError(e instanceof Error?e.message:"Permintaan gagal diproses.");}finally{setBusy(false);}}
  const stamp=(s:string)=>s?new Date(s).toLocaleString("id-ID",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}):"";
  if(!user)return <div className="community-subpage"><CommunityNavigation active="messages"/><div className="gb-page community-subpage-content"><div className="gb-panel"><p>Masuk untuk membuka pesan.</p><button className="btn btn-primary" onClick={login}>Masuk</button></div></div></div>;
  return <div className="community-subpage"><CommunityNavigation active="messages"/><div className="gb-page community-subpage-content community-chat-page">
    <header className="community-chat-head"><Link href="/community/messages" className="community-chat-back">← Semua pesan</Link>{data&&<div><h1>{data.conversation.other.nickname}</h1><small>@{data.conversation.other.username||"member"}</small></div>}</header>
    {error&&<p className="alert">{error}</p>}
    {!data?<div className="gb-panel">Memuat percakapan…</div>:<>
      {data.conversation.status==="pending"&&data.conversation.requestDirection==="received"&&<section className="community-request-banner"><b>Permintaan pesan baru</b><p>Terima permintaan ini untuk membalas dan memulai percakapan.</p><div><button className="btn btn-primary" disabled={busy} onClick={()=>void decide("accept")}>Terima pesan</button><button className="btn btn-ghost" disabled={busy} onClick={()=>void decide("reject")}>Tolak</button></div></section>}
      {data.conversation.status==="pending"&&data.conversation.requestDirection==="sent"&&<div className="community-request-wait">Permintaan pesan terkirim. Menunggu persetujuan member ini.</div>}
      <section className="community-chat-messages">{data.messages.map(m=><div className={"community-chat-bubble "+(m.senderUid===user.uid?"mine":"theirs")} key={m.id}><p>{m.body}</p><small>{stamp(m.createdAt)}</small></div>)}{!data.messages.length&&<div className="gb-empty">Belum ada pesan.</div>}</section>
      {(data.conversation.status==="accepted"||data.conversation.requestDirection==="sent")&&<form className="community-chat-composer" onSubmit={send}><textarea value={draft} onChange={e=>setDraft(e.target.value)} maxLength={2000} rows={2} placeholder="Tulis pesan..." disabled={data.conversation.status==="pending"}/><button className="btn btn-primary" disabled={busy||!draft.trim()||data.conversation.status==="pending"}>{busy?"Mengirim…":"Kirim"}</button></form>}
    </>}
  </div></div>;
}
