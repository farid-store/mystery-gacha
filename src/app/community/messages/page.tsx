"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import CommunityNavigation from "@/components/CommunityNavigation";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";

type Person = { uid: string; nickname: string; username: string };
type ThreadItem = { id: string; status: string; requestDirection: "received" | "sent"; other: Person; lastMessage: string; lastMessageAt: string; unreadCount: number };
type InboxData = { conversations: ThreadItem[]; requests: ThreadItem[]; unreadCount: number };
export default function CommunityMessagesPage() {
  const { user, login } = useAuth(), router = useRouter();
  const [data, setData] = useState<InboxData>({ conversations: [], requests: [], unreadCount: 0 });
  const [target, setTarget] = useState<Person | null>(null), [canMessage, setCanMessage] = useState(true);
  const [draft, setDraft] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const load = useCallback(async () => {
    if (!user) return;
    const result = await apiFetch<InboxData>(user, "/api/community/messages");
    setData(result);
  }, [user]);
  useEffect(() => {
    if (!user) return;
    const params = new URLSearchParams(window.location.search), uid = params.get("to");
    if (uid) void apiFetch<{target:Person;canMessage:boolean}>(user, "/api/community/messages?uid=" + encodeURIComponent(uid))
      .then(x => { setTarget(x.target); setCanMessage(x.canMessage); }).catch(e => setError(e.message));
    void load().catch(e => setError(e.message));
    const timer = window.setInterval(() => { void load().catch(() => {}); }, 12000);
    return () => window.clearInterval(timer);
  }, [user, load]);
  async function send() {
    if (!user || !target || !draft.trim() || busy || !canMessage) return;
    setBusy(true); setError("");
    try {
      const result = await apiFetch<{conversationId:string}>(user, "/api/community/messages", { method:"POST", body:JSON.stringify({recipientUid:target.uid,body:draft.trim()}) });
      router.push("/community/messages/" + result.conversationId);
    } catch (e) { setError(e instanceof Error ? e.message : "Pesan gagal dikirim."); }
    finally { setBusy(false); }
  }
  const date = (value:string) => value ? new Date(value).toLocaleString("id-ID",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}) : "";
  if (!user) return <div className="community-subpage"><CommunityNavigation active="messages"/><div className="gb-page community-subpage-content"><section className="gb-panel"><h2>Pesan Community</h2><p>Masuk untuk mengirim pesan kepada member lain.</p><button className="btn btn-primary" onClick={login}>Masuk</button></section></div></div>;
  return <div className="community-subpage"><CommunityNavigation active="messages"/><div className="gb-page community-subpage-content community-messages-page">
    <header className="gb-pagehead"><span className="gb-eyebrow">COMMUNITY HUB / PRIVATE CHAT</span><h1>Pesan</h1><p>Ruang percakapan pribadi antar-member Golden Break.</p><Link className="gb-link" href="/community">← Kembali ke Community</Link></header>
    {target && <section className="community-message-compose gb-panel"><div><span className="gb-muted">PESAN BARU</span><h2>{target.nickname}</h2><small>@{target.username || "member"}</small></div>
      {canMessage ? <><textarea value={draft} onChange={e=>setDraft(e.target.value)} maxLength={2000} rows={3} placeholder="Tulis pesan pertama..." /><div className="community-message-compose-foot"><small>{draft.length}/2000 · Jika belum saling follow, pesan akan dikirim sebagai permintaan.</small><button className="btn btn-primary" disabled={busy || !draft.trim()} onClick={()=>void send()}>{busy?"Mengirim…":"Kirim pesan"}</button></div></> : <p className="alert">Member ini membatasi siapa yang dapat mengirim pesan. Periksa pengaturan privasi pesan mereka.</p>}
    </section>}
    {error && <p className="alert">{error}</p>}
    <section className="community-message-section"><div className="community-message-section-head"><h2>Permintaan pesan</h2><span>{data.requests.length}</span></div>
      {data.requests.length ? data.requests.map(x=><Link className="community-message-row" href={"/community/messages/"+x.id} key={x.id}><div className="community-message-avatar">{x.other.nickname.slice(0,1).toUpperCase()}</div><div className="community-message-row-main"><b>{x.other.nickname}</b><small>{x.requestDirection==="received"?"Mengirim permintaan pesan":"Permintaan terkirim"} · {x.lastMessage}</small></div><span className="community-message-pill">{x.requestDirection==="received"?"Tinjau":"Menunggu"}</span></Link>) : <div className="gb-empty">Belum ada permintaan pesan.</div>}
    </section>
    <section className="community-message-section"><div className="community-message-section-head"><h2>Inbox</h2><span>{data.conversations.length}</span></div>
      {data.conversations.length ? data.conversations.map(x=><Link className="community-message-row" href={"/community/messages/"+x.id} key={x.id}><div className="community-message-avatar">{x.other.nickname.slice(0,1).toUpperCase()}</div><div className="community-message-row-main"><b>{x.other.nickname}</b><small>{x.lastMessage || "Mulai percakapan"} · {date(x.lastMessageAt)}</small></div>{x.unreadCount>0&&<span className="community-message-unread">{x.unreadCount}</span>}</Link>) : <div className="gb-empty">Belum ada percakapan. Kunjungi profil member untuk memulai pesan.</div>}
    </section>
  </div></div>;
}
