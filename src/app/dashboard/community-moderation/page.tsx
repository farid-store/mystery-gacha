"use client";


import { useDialogs } from "@/components/Dialogs";import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/lib/auth/useAdmin";
import { apiFetch } from "@/lib/api";

type Report = {
  id: string; targetType: "post"|"comment"|"reply"; postId: string; commentId?: string|null; replyId?: string|null;
  reporterUid: string; reporterName: string; targetAuthorUid: string; authorName: string;
  reason: string; detail: string; status: "open"|"resolved"; createdAt: string; contentPreview?: string;
  resolution?: string;
};
export default function CommunityModerationPage(){
  const dialogs = useDialogs();
  const a=useAdmin(), user=a.status==="admin"?a.user:null;
  const [items,setItems]=useState<Report[]>([]),[filter,setFilter]=useState("open"),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const load=useCallback(async()=>{if(!user)return;setBusy(true);setError("");try{const d=await apiFetch<{reports:Report[]}>(user,"/api/admin/community-moderation?status="+filter);setItems(d.reports);}catch(e){setError(e instanceof Error?e.message:"Gagal memuat laporan.");}finally{setBusy(false);}},[user,filter]);
  useEffect(()=>{void load();},[load]);
  async function act(reportId:string,action:"hide"|"restore"|"resolve"|"reopen"){if(!user)return;const confirmText=action==="hide"?"Konten akan disembunyikan dari komunitas. Lanjutkan?":action==="restore"?"Pulihkan konten ini?":action==="resolve"?"Tandai laporan selesai?":"Buka kembali laporan?";if(!(await dialogs.confirm(confirmText,{title:"Konfirmasi moderasi",confirmLabel:"Lanjutkan"})))return;setBusy(true);try{await apiFetch(user,"/api/admin/community-moderation",{method:"POST",body:JSON.stringify({reportId,action})});await load();}catch(e){setError(e instanceof Error?e.message:"Tindakan gagal.");setBusy(false);}}
  if(a.status==="loading")return <div className="skeleton" style={{height:220}}/>;
  if(a.status!=="admin")return <p className="muted">Akses admin diperlukan. Moderator Support tidak otomatis memiliki izin moderasi komunitas.</p>;
  return <div className="stack">
    <div className="row space"><div><span className="gb-eyebrow">COMMUNITY SAFETY</span><h1>Community Moderation</h1><p className="small muted">Tinjau laporan dan lakukan tindakan moderasi. Semua tindakan dicatat ke adminLogs.</p></div><Link href="/dashboard" className="btn btn-sm">← Dashboard</Link></div>
    <div className="row"><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="open">Menunggu review</option><option value="resolved">Selesai</option><option value="all">Semua laporan</option></select><button className="btn btn-outline btn-sm" disabled={busy} onClick={()=>void load()}>{busy?"Memuat…":"Muat ulang"}</button></div>
    {error&&<div className="alert">{error}</div>}
    <section className="stack">
      {items.map(r=><article className="card stack" key={r.id}>
        <div className="row space"><b>{r.targetType==="post"?"Postingan":r.targetType==="comment"?"Komentar":"Balasan komentar"}</b><span className={"badge "+(r.status==="open"?"badge-scheduled":"badge-active")}>{r.status==="open"?"Menunggu":"Selesai"}</span></div>
        <p>{r.contentPreview||"Konten tidak tersedia atau sudah dihapus."}</p>
        <div className="small muted">Pelapor: {r.reporterName} · Pemilik: {r.authorName}</div>
        <div className="small muted">Alasan: {r.reason} · {r.createdAt?new Date(r.createdAt).toLocaleString("id-ID"):""}</div>
        {r.detail&&<p className="small">Keterangan: {r.detail}</p>}
        <div className="row">
          {r.status==="open"? <><button className="btn btn-primary btn-sm" disabled={busy} onClick={()=>void act(r.id,"hide")}>Sembunyikan & selesaikan</button><button className="btn btn-outline btn-sm" disabled={busy} onClick={()=>void act(r.id,"resolve")}>Selesaikan tanpa tindakan</button></>:<button className="btn btn-outline btn-sm" disabled={busy} onClick={()=>void act(r.id,"reopen")}>Buka kembali</button>}
          {r.status==="resolved"&&r.resolution==="hide"&&<button className="btn btn-ghost btn-sm" disabled={busy} onClick={()=>void act(r.id,"restore")}>Pulihkan konten</button>}
        </div>
      </article>)}
      {!busy&&items.length===0&&<div className="card muted">Tidak ada laporan pada filter ini.</div>}
    </section>
  </div>;
}
