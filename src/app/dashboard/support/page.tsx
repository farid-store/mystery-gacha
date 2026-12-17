"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSupportStaff } from "@/lib/auth/useSupportStaff";
import { useToast } from "@/components/Toast";
import { apiFetch, formatDate } from "@/lib/api";
import { Icon } from "@/components/Icon";

type Ticket = { id: string; userId: string; userEmail: string; userName: string; subject: string; category: string; status: string; createdAt: string; updatedAt: string; lastMessage: string; messageCount: number; adminUnread: boolean };
type Message = { id: string; sender: string; senderEmail?: string; message: string; createdAt: string };
const STATUS: Record<string, string> = { open: "Baru", in_progress: "Sedang ditangani", waiting_user: "Menunggu pengguna", resolved: "Selesai" };
const CATEGORIES: Record<string, string> = { account: "Akun", verification: "Verifikasi", payment: "Pembayaran", pdf: "PDF Module", reward: "Reward", technical: "Teknis", other: "Lainnya" };

export default function AdminSupportPage() {
  const a = useSupportStaff();
  const toast = useToast();
  const [items, setItems] = useState<Ticket[]>([]);
  const [selected, setSelected] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [reply, setReply] = useState("");
  const [status, setStatus] = useState("in_progress");
  const [busy, setBusy] = useState(false);
  const user = a.status === "staff" ? a.user : null;

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const d = await apiFetch<{ items: Ticket[] }>(user, "/api/admin/support");
      setItems(d.items);
      if (selected && !d.items.some((x) => x.id === selected)) setSelected("");
    } catch (e) { toast((e as Error).message, "err"); }
  }, [user, selected, toast]);

  useEffect(() => { load(); }, [load]);

  const loadThread = useCallback(async (id: string) => {
    if (!user || !id) return;
    try {
      const d = await apiFetch<{ ticket: Ticket; messages: Message[] }>(user, "/api/admin/support/" + encodeURIComponent(id));
      setMessages(d.messages);
      setStatus(d.ticket.status);
    } catch (e) { toast((e as Error).message, "err"); }
  }, [user, toast]);

  useEffect(() => { if (selected) loadThread(selected); else setMessages([]); }, [selected, loadThread]);

  async function updateTicket() {
    if (!user || !selected || (!reply.trim() && !status)) return;
    setBusy(true);
    try {
      await apiFetch(user, "/api/admin/support/" + encodeURIComponent(selected), { method: "POST", body: JSON.stringify({ message: reply, status }) });
      setReply("");
      toast("Tiket berhasil diperbarui.", "ok");
      await Promise.all([loadThread(selected), load()]);
    } catch (e) { toast((e as Error).message, "err"); }
    finally { setBusy(false); }
  }

  if (a.status === "loading") return <div className="skeleton" style={{ height: 260 }} />;
  if (a.status === "anon") return <p className="muted">Silakan masuk terlebih dahulu.</p>;
  if (a.status === "denied") return <div className="card"><h3>Akses ditolak</h3></div>;
  if (a.status === "error") return <p className="muted">Error: {a.message}</p>;

  const current = items.find((x) => x.id === selected);
  const openCount = items.filter((x) => x.status !== "resolved").length;
  const unreadCount = items.filter((x) => x.adminUnread).length;
  return <div className="stack">
    <div className="row space"><div><span className="gb-eyebrow">CUSTOMER CARE</span><h1>Ticket Support</h1><p className="small">Kelola pengaduan pengguna dan balas percakapan dari satu tempat.</p></div><Link href={a.isAdmin ? "/dashboard" : "/moderator"} className="btn btn-sm">← Kembali</Link></div>
    <div className="grid"><div className="stat"><b>{items.length}</b><span>Total tiket dimuat</span></div><div className="stat"><b>{openCount}</b><span>Belum selesai</span></div><div className="stat"><b>{unreadCount}</b><span>Pesan baru</span></div></div>
    <div className="gb-support-admin-grid">
      <section className="card stack"><div className="row space"><h2>Antrean tiket</h2><button className="btn btn-sm" onClick={load}>Muat ulang</button></div>
        {items.length === 0 ? <p className="muted">Belum ada tiket masuk.</p> : items.map((t) => <button type="button" className={"gb-ticket-row " + (selected === t.id ? "is-selected" : "")} key={t.id} onClick={() => setSelected(t.id)}><span><b>{t.subject}</b><small>{t.userEmail || t.userId} · {CATEGORIES[t.category] ?? t.category}</small><small>{STATUS[t.status] ?? t.status} · {formatDate(t.updatedAt)}{t.adminUnread ? " · BARU" : ""}</small><small>{t.lastMessage}</small></span><Icon name="arrow-right" size={16} /></button>)}
      </section>
      <section className="card stack">
        {!current ? <div className="gb-empty"><Icon name="info" size={24} /><p>Pilih tiket untuk membaca percakapan.</p></div> : <>
          <div><span className="gb-eyebrow">{CATEGORIES[current.category] ?? current.category}</span><h2>{current.subject}</h2><p className="small">{current.userName || "Pengguna"} · {current.userEmail || current.userId} · Dibuat {formatDate(current.createdAt)}</p></div>
          <div className="gb-ticket-thread">{messages.map((m) => <article className={"gb-ticket-message " + (m.sender === "admin" ? "from-admin" : "from-user")} key={m.id}><div className="row space"><b>{m.sender === "admin" ? "Admin" : "Pengguna"}</b><small>{formatDate(m.createdAt)}</small></div><p>{m.message}</p></article>)}</div>
          <label className="field">Status tiket<select value={status} onChange={(e) => setStatus(e.target.value)}><option value="open">Baru</option><option value="in_progress">Sedang ditangani</option><option value="waiting_user">Menunggu pengguna</option><option value="resolved">Selesai</option></select></label>
          <label className="field">Balasan admin<textarea rows={4} maxLength={2000} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Tulis jawaban atau langkah penyelesaian..." /></label>
          <button className="btn btn-primary" disabled={busy || (!reply.trim() && status === current.status)} onClick={updateTicket}>{busy ? "Menyimpan..." : "Kirim balasan / perbarui status"}</button>
        </>}
      </section>
    </div>
  </div>;
}
