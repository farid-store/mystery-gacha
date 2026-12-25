"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { Icon } from "@/components/Icon";

type Attachment = { id: string; name: string; contentType: string; size: number };
type ChatMessage = { id: string; sender: string; message: string; createdAt: string; attachment?: Attachment | null; readAt?: string | null };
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
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [adminOnline, setAdminOnline] = useState(false);
  const [adminTyping, setAdminTyping] = useState(false);
  const [attachmentUrls, setAttachmentUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    try { const raw = localStorage.getItem(STORAGE_KEY); if (raw) setChat(JSON.parse(raw) as StoredChat); } catch {}
  }, []);

  useEffect(() => {
    const openFromShell = () => setOpen(true);
    window.addEventListener("gb:open-live-chat", openFromShell);
    return () => window.removeEventListener("gb:open-live-chat", openFromShell);
  }, []);

  const headers = useCallback(async (json = false) => {
    const h: Record<string,string> = {};
    if (json) h["Content-Type"] = "application/json";
    if (user) h.Authorization = "Bearer " + await user.getIdToken();
    if (chat?.accessToken) h["x-chat-access-token"] = chat.accessToken;
    return h;
  }, [user, chat]);

  const request = useCallback(async (url: string, init: RequestInit = {}) => {
    const h = await headers(Boolean(init.body && !(init.body instanceof FormData)));
    const response = await fetch(url, { ...init, headers: { ...h, ...(init.headers ?? {}) } });
    if (!response.ok) throw new Error(await response.text() || "Permintaan gagal.");
    return response.json();
  }, [headers]);

  const load = useCallback(async () => {
    if (!chat) return;
    try {
      const data = await request("/api/chat/" + encodeURIComponent(chat.id));
      setMessages(data.messages ?? []);
      setAdminTyping(Number(data.chat?.typingAdminUntil ?? 0) > Date.now());
      setError("");
    } catch (e) { setError((e as Error).message); }
  }, [chat, request]);

  useEffect(() => {
    if (!open || !chat) return;
    void load();
    const timer = window.setInterval(() => void load(), 3000);
    return () => window.clearInterval(timer);
  }, [open, chat, load]);

  useEffect(() => {
    if (!open) return;
    const check = async () => {
      try { const r = await fetch("/api/admin/chat/presence", { cache: "no-store" }); if (r.ok) setAdminOnline(Boolean((await r.json()).online)); }
      catch {}
    };
    void check();
    const timer = window.setInterval(() => void check(), 15000);
    return () => window.clearInterval(timer);
  }, [open]);

  useEffect(() => {
    if (!chat || !draft.trim() || !open) return;
    const sendTyping = async () => {
      try { await request("/api/chat/" + encodeURIComponent(chat.id) + "/typing", { method: "POST", body: JSON.stringify({ typing: true }) }); } catch {}
    };
    void sendTyping();
    const timer = window.setInterval(() => void sendTyping(), 2500);
    return () => { window.clearInterval(timer); void request("/api/chat/" + encodeURIComponent(chat.id) + "/typing", { method: "POST", body: JSON.stringify({ typing: false }) }).catch(() => {}); };
  }, [chat, draft, open, request]);

  useEffect(() => {
    if (!chat) return;
    let active = true;
    const urls: Record<string,string> = {};
    const loadImages = async () => {
      for (const m of messages) {
        if (!m.attachment || urls[m.attachment.id]) continue;
        try {
          const response = await fetch("/api/chat/" + encodeURIComponent(chat.id) + "/attachments/" + encodeURIComponent(m.attachment.id), { headers: await headers() });
          if (response.ok) urls[m.attachment.id] = URL.createObjectURL(await response.blob());
        } catch {}
      }
      if (active) setAttachmentUrls((old) => ({ ...old, ...urls }));
      else Object.values(urls).forEach(URL.revokeObjectURL);
    };
    void loadImages();
    return () => { active = false; Object.values(urls).forEach(URL.revokeObjectURL); };
  }, [chat, messages, headers]);

  async function send() {
    if ((!draft.trim() && !file) || busy) return;
    setBusy(true); setError("");
    try {
      if (!chat) {
        if (!user && !name.trim()) throw new Error("Nama wajib diisi.");
        const h: Record<string,string> = { "Content-Type": "application/json" };
        if (user) h.Authorization = "Bearer " + await user.getIdToken();
        const response = await fetch("/api/chat", { method: "POST", headers: h, body: JSON.stringify({ message: draft.trim() || "Mengirim gambar", name, email }) });
        if (!response.ok) throw new Error(await response.text());
        const created = await response.json() as StoredChat;
        setChat(created); localStorage.setItem(STORAGE_KEY, JSON.stringify(created));
        setMessages([{ id: "first", sender: "user", message: draft.trim() || "Mengirim gambar", createdAt: new Date().toISOString() }]);
        setDraft("");
        if (file) setError("Chat dibuat. Kirim gambar sebagai pesan berikutnya.");
      } else {
        let attachmentId = "";
        if (file) {
          setUploading(true);
          const form = new FormData(); form.set("file", file);
          const uploaded = await request("/api/chat/" + encodeURIComponent(chat.id) + "/attachments", { method: "POST", body: form });
          attachmentId = uploaded.attachment.id;
          setUploading(false);
        }
        await request("/api/chat/" + encodeURIComponent(chat.id), { method: "POST", body: JSON.stringify({ message: draft.trim(), ...(attachmentId ? { attachmentId } : {}) }) });
        setDraft(""); setFile(null); await load();
      }
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); setUploading(false); }
  }

  return (
    <div className="gb-livechat-root">
      {open && <section className="gb-livechat-panel" aria-label="Live Chat Support">
        <header className="gb-livechat-head">
          <span className="gb-livechat-avatar"><Icon name="message-circle" size={19} /></span>
          <span><b>Golden Break Support</b><small><i className={"gb-presence-dot " + (adminOnline ? "is-online" : "")}/> {adminOnline ? "Admin sedang online" : "Admin sedang offline"}</small></span>
          <button type="button" aria-label="Tutup chat" onClick={() => setOpen(false)}>×</button>
        </header>
        <div className="gb-livechat-body">
          {!chat && !user && <div className="gb-livechat-identity">
            <label>Nama<input value={name} onChange={e => setName(e.target.value)} maxLength={80} placeholder="Nama Anda" /></label>
            <label>Email (opsional)<input value={email} onChange={e => setEmail(e.target.value)} maxLength={160} type="email" placeholder="Email untuk dihubungi" /></label>
          </div>}
          {messages.length === 0 && <p className="gb-livechat-welcome">Halo! Ada yang bisa kami bantu? Kirim pertanyaan Anda di sini.</p>}
          {messages.map(m => <div key={m.id} className={"gb-livechat-message " + (m.sender === "admin" ? "from-admin" : "from-user")}>
            <small>{m.sender === "admin" ? "Golden Break Support" : "Anda"} · {new Date(m.createdAt).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"})}</small>
            {m.attachment && attachmentUrls[m.attachment.id] && <a href={attachmentUrls[m.attachment.id]} target="_blank" rel="noreferrer"><img className="gb-chat-image" src={attachmentUrls[m.attachment.id]} alt={m.attachment.name}/></a>}
            {m.message && <p>{m.message}</p>}
            {m.sender === "user" && <small className="gb-chat-receipt">{m.readAt ? "Dibaca" : m.createdAt ? "Terkirim" : ""}</small>}
          </div>)}
          {adminTyping && <p className="gb-chat-typing">Admin sedang mengetik…</p>}
          {error && <p className="gb-livechat-error">{error}</p>}
        </div>
        <form className="gb-livechat-compose" onSubmit={e => { e.preventDefault(); void send(); }}>
          <label className="gb-chat-upload" title="Lampirkan gambar"><Icon name="image" size={19}/><input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={e=>setFile(e.target.files?.[0] ?? null)} /></label>
          <input value={draft} onChange={e => setDraft(e.target.value)} maxLength={2000} placeholder={file ? file.name : "Tulis pesan..."} aria-label="Tulis pesan" />
          <button type="submit" disabled={busy || (!draft.trim() && !file)} aria-label="Kirim pesan"><Icon name="arrow-right" size={19}/></button>
        </form>
        {file && <div className="gb-chat-file-note">{file.name} · {(file.size/1024/1024).toFixed(1)} MB <button type="button" onClick={()=>setFile(null)}>Batal</button></div>}
        {uploading && <small className="gb-chat-file-note">Mengunggah gambar…</small>}
      </section>}
      <button type="button" className="gb-livechat-launcher" onClick={() => setOpen(v => !v)} aria-label={open ? "Tutup Live Chat" : "Hubungi Live Chat Support"}>
        <Icon name="message-circle" size={22}/><span>{open ? "Tutup" : "Live Chat"}</span>
      </button>
    </div>
  );
}
