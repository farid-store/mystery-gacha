"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/lib/auth/useAdmin";
import { apiFetch, formatDate } from "@/lib/api";

type Chat = { id: string; userName: string; userEmail?: string | null; userId?: string | null; status: string; lastMessage: string; messageCount: number; adminUnread: boolean; updatedAt: string; createdAt: string };
type Message = { id: string; sender: string; message: string; createdAt: string };

export default function AdminLiveChatPage() {
  const a = useAdmin();
  const user = a.status === "admin" ? a.user : null;
  const [items, setItems] = useState<Chat[]>([]);
  const [selected, setSelected] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("open");

  const load = useCallback(async () => {
    if (!user) return;
    const d = await apiFetch<{ items: Chat[] }>(user, "/api/admin/chat");
    setItems(d.items);
  }, [user]);

  const loadThread = useCallback(async (id: string) => {
    if (!user || !id) return;
    const d = await apiFetch<{ chat: Chat; messages: Message[] }>(user, "/api/admin/chat/" + encodeURIComponent(id));
    setMessages(d.messages);
    setStatus(d.chat.status);
  }, [user]);

  useEffect(() => {
    if (!user) return;
    void load().catch(() => {});
    const timer = window.setInterval(() => void load().catch(() => {}), 5000);
    return () => window.clearInterval(timer);
  }, [user, load]);

  useEffect(() => {
    if (!selected) return;
    void loadThread(selected).catch(() => {});
    const timer = window.setInterval(() => void loadThread(selected).catch(() => {}), 3000);
    return () => window.clearInterval(timer);
  }, [selected, loadThread]);

  async function submit() {
    if (!user || !selected || busy || (!draft.trim() && !status)) return;
    setBusy(true);
    try {
      await apiFetch(user, "/api/admin/chat/" + encodeURIComponent(selected), { method: "POST", body: JSON.stringify({ message: draft, status }) });
      setDraft("");
      await Promise.all([load(), loadThread(selected)]);
    } finally { setBusy(false); }
  }

  if (a.status === "loading") return <div className="skeleton" style={{height:260}}/>;
  if (a.status !== "admin") return <p className="muted">Akses admin diperlukan.</p>;
  const current = items.find(x => x.id === selected);
  return <div className="stack">
    <div className="row space"><div><span className="gb-eyebrow">CUSTOMER CARE</span><h1>Live Chat</h1><p className="small">Percakapan langsung dengan member dan pengunjung website.</p></div><Link href="/dashboard" className="btn btn-sm">← Dashboard</Link></div>
    <div className="grid"><div className="stat"><b>{items.length}</b><span>Total percakapan</span></div><div className="stat"><b>{items.filter(x=>x.status!=="closed").length}</b><span>Masih terbuka</span></div><div className="stat"><b>{items.filter(x=>x.adminUnread).length}</b><span>Pesan belum dibaca</span></div></div>
    <div className="gb-chat-admin-grid">
      <section className="card stack"><div className="row space"><b>Antrean chat</b><button className="btn btn-sm" onClick={()=>void load()}>Muat ulang</button></div>
        {items.length===0?<p className="muted">Belum ada percakapan.</p>:items.map(x=><button type="button" key={x.id} className={"gb-ticket-row "+(selected===x.id?"is-selected":"")} onClick={()=>setSelected(x.id)}><span><b>{x.userName}</b><small>{x.userEmail || (x.userId ? "Member" : "Pengunjung")}</small><small>{x.status==="closed"?"Ditutup":"Terbuka"} · {formatDate(x.updatedAt)}{x.adminUnread?" · BARU":""}</small><small>{x.lastMessage}</small></span></button>)}
      </section>
      <section className="card stack">
        {!current?<div className="gb-empty"><p>Pilih percakapan untuk mulai membalas.</p></div>:<>
          <div><b>{current.userName}</b><p className="small">{current.userEmail || (current.userId?"Member terdaftar":"Pengunjung")}</p></div>
          <div className="gb-ticket-thread">{messages.map(m=><article key={m.id} className={"gb-ticket-message "+(m.sender==="admin"?"from-admin":"from-user")}><div className="row space"><b>{m.sender==="admin"?"Admin":"Pengguna"}</b><small>{formatDate(m.createdAt)}</small></div><p>{m.message}</p></article>)}</div>
          <label className="field">Status<select value={status} onChange={e=>setStatus(e.target.value)}><option value="open">Terbuka</option><option value="closed">Ditutup</option></select></label>
          <label className="field">Balasan<textarea rows={3} maxLength={2000} value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Tulis balasan untuk pengguna..."/></label>
          <button className="btn btn-primary" disabled={busy||(!draft.trim()&&status===current.status)} onClick={()=>void submit()}>{busy?"Mengirim...":"Kirim balasan / perbarui status"}</button>
        </>}
      </section>
    </div>
  </div>;
}
