"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";
import { Icon } from "@/components/Icon";

type ChatMessage = { id: string; sender: string; message: string; createdAt: string };
type StoredChat = { id: string; accessToken: string | null };

const STORAGE_KEY = "gb-live-chat-v1";

export function LiveChatWidget() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [chat, setChat] = useState<StoredChat | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setChat(JSON.parse(raw) as StoredChat);
    } catch {}
  }, []);

  const load = useCallback(async () => {
    if (!chat) return;
    try {
      const url = "/api/chat/" + encodeURIComponent(chat.id) + (chat.accessToken ? "?accessToken=" + encodeURIComponent(chat.accessToken) : "");
      const data = user ? await apiFetch<{ messages: ChatMessage[] }>(user, url) : await fetch(url).then(async r => { if (!r.ok) throw new Error("Tidak dapat memuat percakapan."); return r.json(); });
      setMessages(data.messages);
      setError("");
    } catch (e) { setError((e as Error).message); }
  }, [chat, user]);

  useEffect(() => {
    if (!open || !chat) return;
    void load();
    const timer = window.setInterval(() => void load(), 4000);
    return () => window.clearInterval(timer);
  }, [open, chat, load]);

  async function send() {
    if (!draft.trim() || busy) return;
    setBusy(true); setError("");
    try {
      if (!chat) {
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (user) headers.Authorization = "Bearer " + await user.getIdToken();
        const response = await fetch("/api/chat", { method: "POST", headers, body: JSON.stringify({ message: draft, name, email }) });
        if (!response.ok) throw new Error(await response.text());
        const created = await response.json() as StoredChat;
        setChat(created);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(created));
        setMessages([{ id: "first", sender: "user", message: draft, createdAt: new Date().toISOString() }]);
      } else {
        const path = "/api/chat/" + encodeURIComponent(chat.id) + (chat.accessToken ? "?accessToken=" + encodeURIComponent(chat.accessToken) : "");
        if (user) await apiFetch(user, path, { method: "POST", body: JSON.stringify({ message: draft }) });
        else {
          const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: draft }) });
          if (!response.ok) throw new Error(await response.text());
        }
        await load();
      }
      setDraft("");
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div className="gb-livechat-root">
      {open && <section className="gb-livechat-panel" aria-label="Live Chat Support">
        <header className="gb-livechat-head">
          <span className="gb-livechat-avatar"><Icon name="info" size={19} /></span>
          <span><b>Golden Break Support</b><small>Biasanya membalas secepatnya</small></span>
          <button type="button" aria-label="Tutup chat" onClick={() => setOpen(false)}>×</button>
        </header>
        <div className="gb-livechat-body">
          {!chat && !user && <div className="gb-livechat-identity">
            <label>Nama<input value={name} onChange={e => setName(e.target.value)} maxLength={80} placeholder="Nama Anda" /></label>
            <label>Email (opsional)<input value={email} onChange={e => setEmail(e.target.value)} maxLength={160} type="email" placeholder="Email untuk dihubungi" /></label>
          </div>}
          {messages.length === 0 && <p className="gb-livechat-welcome">Halo! Ada yang bisa kami bantu? Kirim pertanyaan Anda di sini.</p>}
          {messages.map(m => <div key={m.id} className={"gb-livechat-message " + (m.sender === "admin" ? "from-admin" : "from-user")}><small>{m.sender === "admin" ? "Golden Break Support" : "Anda"}</small><p>{m.message}</p></div>)}
          {error && <p className="gb-livechat-error">{error}</p>}
        </div>
        <form className="gb-livechat-compose" onSubmit={e => { e.preventDefault(); void send(); }}>
          <input value={draft} onChange={e => setDraft(e.target.value)} maxLength={2000} placeholder="Tulis pesan..." aria-label="Tulis pesan" />
          <button type="submit" disabled={busy || !draft.trim()} aria-label="Kirim pesan"><Icon name="arrow-right" size={19}/></button>
        </form>
      </section>}
      <button type="button" className="gb-livechat-launcher" onClick={() => setOpen(v => !v)} aria-label={open ? "Tutup Live Chat" : "Hubungi Live Chat Support"}>
        <Icon name="info" size={22}/><span>{open ? "Tutup" : "Live Chat"}</span>
      </button>
    </div>
  );
}
