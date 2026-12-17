"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useToast } from "@/components/Toast";
import { apiFetch, formatDate } from "@/lib/api";
import { Icon } from "@/components/Icon";

type Ticket = { id: string; subject: string; category: string; status: string; createdAt: string; updatedAt: string; lastMessage: string; messageCount: number };
type Message = { id: string; sender: string; message: string; createdAt: string };
const STATUS: Record<string, string> = { open: "Baru", in_progress: "Sedang ditangani", waiting_user: "Menunggu balasan Anda", resolved: "Selesai" };
const CATEGORIES = [{ value: "account", label: "Akun & membership" }, { value: "verification", label: "Verifikasi partner" }, { value: "payment", label: "Pembayaran" }, { value: "pdf", label: "PDF Module" }, { value: "reward", label: "Reward & gacha" }, { value: "technical", label: "Kendala teknis" }, { value: "other", label: "Lainnya" }];

export default function SupportPage() {
  const { user, loading, login } = useAuth();
  const toast = useToast();
  const [items, setItems] = useState<Ticket[]>([]);
  const [selected, setSelected] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("other");
  const [message, setMessage] = useState("");
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { const id = new URLSearchParams(window.location.search).get("ticket"); if (id) setSelected(id); }, []);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const d = await apiFetch<{ items: Ticket[] }>(user, "/api/member/support");
      setItems(d.items);
      if (selected && !d.items.some((x) => x.id === selected)) setSelected("");
    } catch (e) { toast((e as Error).message, "err"); }
  }, [user, toast, selected]);
  useEffect(() => { load(); }, [load]);

  const loadThread = useCallback(async (id: string) => {
    if (!user || !id) return;
    try {
      const d = await apiFetch<{ messages: Message[] }>(user, "/api/member/support/" + encodeURIComponent(id));
      setMessages(d.messages);
    } catch (e) { toast((e as Error).message, "err"); }
  }, [user, toast]);
  useEffect(() => { if (selected) loadThread(selected); else setMessages([]); }, [selected, loadThread]);

  async function createTicket() {
    if (!user) return;
    setBusy(true);
    try {
      const d = await apiFetch<{ id: string }>(user, "/api/member/support", { method: "POST", body: JSON.stringify({ subject, category, message }) });
      toast("Tiket berhasil dibuat. Tim support akan menindaklanjuti.", "ok");
      setSubject(""); setMessage(""); setCategory("other");
      setSelected(d.id);
      await load();
    } catch (e) { toast((e as Error).message, "err"); }
    finally { setBusy(false); }
  }

  async function sendReply() {
    if (!user || !selected || !reply.trim()) return;
    setBusy(true);
    try {
      await apiFetch(user, "/api/member/support/" + encodeURIComponent(selected), { method: "POST", body: JSON.stringify({ message: reply }) });
      setReply("");
      await Promise.all([loadThread(selected), load()]);
      toast("Balasan terkirim.", "ok");
    } catch (e) { toast((e as Error).message, "err"); }
    finally { setBusy(false); }
  }

  if (loading) return <div className="skeleton" style={{ height: 280 }} />;
  if (!user) return <div className="gb-page"><div className="gb-pagehead"><span className="gb-eyebrow">HELP CENTER</span><h1>Ticket Support</h1><p>Pusat bantuan untuk kendala akun, verifikasi, pembayaran, materi, reward, dan masalah teknis.</p></div><div className="gb-empty gb-empty-lg"><Icon name="shield" size={28} /><h2>Masuk untuk mengirim pengaduan</h2><p>Tiket terhubung ke akun agar riwayat dan balasan support tetap aman dan bisa dilacak.</p><button className="btn btn-primary" onClick={login}>Masuk dengan Google</button></div></div>;

  const active = items.find((x) => x.id === selected);
  return <div className="gb-page">
    <div className="gb-pagehead"><span className="gb-eyebrow">HELP CENTER</span><h1>Ticket Support</h1><p>Sampaikan kendala Anda melalui tiket. Semua percakapan dan perubahan status tersimpan di akun.</p></div>
    <div className="gb-account-grid">
      <section className="gb-panel">
        <div className="gb-panel-head"><b><Icon name="plus" size={17} /> Buat tiket baru</b></div>
        <div className="gb-form">
          <label className="field">Kategori<select value={category} onChange={(e) => setCategory(e.target.value)}>{CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select></label>
          <label className="field">Subjek<input value={subject} maxLength={120} onChange={(e) => setSubject(e.target.value)} placeholder="Contoh: Pembayaran PDF Advance belum diverifikasi" /></label>
          <label className="field">Jelaskan kendala<textarea value={message} maxLength={2000} rows={5} onChange={(e) => setMessage(e.target.value)} placeholder="Ceritakan kronologi dan informasi yang membantu tim support memeriksa kendala." /></label>
          <button className="btn btn-primary" disabled={busy || !subject.trim() || !message.trim()} onClick={createTicket}>{busy ? "Mengirim..." : "Kirim tiket"}</button>
        </div>
      </section>
      <section className="gb-panel">
        <div className="gb-panel-head"><b>Tiket saya</b><span className="badge">{items.length} tiket</span></div>
        {items.length === 0 ? <div className="gb-empty"><Icon name="info" size={22} /><p>Belum ada tiket support.</p></div> :
          <div className="gb-list">{items.map((t) => <button type="button" className={"gb-ticket-row " + (selected === t.id ? "is-selected" : "")} key={t.id} onClick={() => setSelected(t.id)}><span><b>{t.subject}</b><small>{STATUS[t.status] ?? t.status} · {formatDate(t.updatedAt)} · {t.messageCount} pesan</small><small>{t.lastMessage}</small></span><Icon name="arrow-right" size={16} /></button>)}</div>}
      </section>
    </div>
    {active && <section className="gb-panel">
      <div className="gb-panel-head"><div><b>{active.subject}</b><p className="gb-muted">Tiket dibuat {formatDate(active.createdAt)}</p></div><span className="badge">{STATUS[active.status] ?? active.status}</span></div>
      <div className="gb-ticket-thread">{messages.map((m) => <article className={"gb-ticket-message " + (m.sender === "admin" ? "from-admin" : "from-user")} key={m.id}><div className="row space"><b>{m.sender === "admin" ? "Golden Break Support" : "Anda"}</b><small>{formatDate(m.createdAt)}</small></div><p>{m.message}</p></article>)}</div>
      <label className="field">Balas tiket<textarea rows={3} maxLength={2000} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Tambahkan informasi atau balas pertanyaan admin..." /></label>
      <button className="btn btn-primary" disabled={busy || !reply.trim()} onClick={sendReply}>Kirim balasan</button>
    </section>}
    <div className="gb-cta-row"><Link href="/member" className="btn btn-outline">Kembali ke akun member</Link></div>
  </div>;
}
