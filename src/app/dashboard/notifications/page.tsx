"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/lib/auth/useAdmin";
import { apiFetch, formatDate } from "@/lib/api";

type N = {
  id: string;
  title: string;
  body: string;
  category: string;
  deepLink: string | null;
  createdAt: string;
};

const CATS = [
  ["announcements", "Pengumuman"],
  ["events_giveaways", "Event & Giveaway"],
  ["new_challenges", "Challenge Baru"],
  ["reward_updates", "Hadiah"],
  ["account_security", "Akun / Keamanan"],
];

export default function AdminNotificationsPage() {
  const a = useAdmin();
  const [items, setItems] = useState<N[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [testBusy, setTestBusy] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState("announcements");
  const [deepLink, setDeepLink] = useState("");
  const [sendPush, setSendPush] = useState(false);

  const user = a.status === "admin" ? a.user : null;

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const d = await apiFetch<{ items: N[] }>(user, "/api/admin/notifications");
      setItems(d.items);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    if (!window.confirm("Kirim notifikasi ini ke inbox SEMUA pengguna?")) return;
    setBusy(true);
    setMsg(null);
    try {
      await apiFetch(user, "/api/admin/notifications", {
        method: "POST",
        body: JSON.stringify({ title, body, category, deepLink, sendPush }),
      });
      setTitle(""); setBody(""); setDeepLink("");
      setMsg("Notifikasi tersimpan. Push dikirim jika dipilih.");
      load();
    } catch (err) {
      setMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function testPush(cat: string, label: string) {
    if (!user || testBusy) return;
    if (!window.confirm(`Kirim PUSH TEST kategori "${label}" ke semua user yang mengaktifkan push? Pesan akan diberi label [SYSTEM TEST] dan tidak masuk inbox.`)) return;
    setTestBusy(cat);
    setMsg(null);
    try {
      const result = await apiFetch<{ sentCount: number; failedCount: number; tokenCount: number }>(
        user,
        "/api/admin/notifications/test",
        { method: "POST", body: JSON.stringify({ category: cat }) }
      );
      setMsg(`Test ${label} selesai: ${result.sentCount} berhasil, ${result.failedCount} gagal dari ${result.tokenCount} token.`);
    } catch (err) {
      setMsg((err as Error).message);
    } finally {
      setTestBusy(null);
    }
  }

  async function remove(id: string) {
    if (!user || !window.confirm("Hapus notifikasi ini dari semua inbox?")) return;
    try {
      await apiFetch(user, `/api/admin/notifications?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      load();
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  if (a.status === "loading") return <p className="muted">Memeriksa akses...</p>;
  if (a.status === "anon") return <p className="muted">Silakan masuk terlebih dahulu.</p>;
  if (a.status === "denied") return <div className="card"><h3>Akses ditolak</h3></div>;
  if (a.status === "error") return <p className="muted">Error: {a.message}</p>;

  return (
    <div className="stack">
      <div className="row space">
        <h1>Notification Composer</h1>
        <Link href="/dashboard/notification-settings" className="btn">Pengaturan Notifikasi</Link>
        <Link href="/dashboard" className="btn">← Dashboard</Link>
      </div>

      <section className="card stack">
        <div>
          <h3>Test Push Notification</h3>
          <p className="small muted">Kirim notifikasi percobaan untuk tiap kategori ke semua user yang mengaktifkan browser push. Test tidak disimpan ke inbox.</p>
        </div>
        <div className="stack">
          {CATS.map(([v, label]) => (
            <div className="row space" key={v}>
              <span>{label}</span>
              <button type="button" className="btn" disabled={!!testBusy || busy} onClick={() => testPush(v, label)}>
                {testBusy === v ? "Mengirim test..." : "Test"}
              </button>
            </div>
          ))}
        </div>
        <p className="small"><strong>[SYSTEM TEST]</strong> Ini hanya test sistem. Bukan pengumuman atau notifikasi resmi.</p>
        {msg && <p className="small muted">{msg}</p>}
      </section>

      <form className="card stack" onSubmit={send}>
        <h3>Notifikasi baru (inbox semua pengguna)</h3>
        <label className="field">Judul
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} required />
        </label>
        <label className="field">Isi
          <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={500} rows={3} required />
        </label>
        <div className="grid">
          <label className="field">Kategori
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label className="field">Deep link (opsional, path internal)
            <input value={deepLink} onChange={(e) => setDeepLink(e.target.value)} placeholder="/events" />
          </label>
        </div>
        <label className="row"><input type="checkbox" checked={sendPush} onChange={(e) => setSendPush(e.target.checked)} /> Kirim juga sebagai browser push</label>
        <div className="row">
          <button className="btn btn-primary" disabled={busy}>{busy ? "Mengirim..." : "Kirim ke inbox"}</button>
          {msg && <span className="muted">{msg}</span>}
        </div>
        <p className="small">
          Notifikasi selalu tersimpan di inbox. Browser push dikirim hanya ke pengguna yang telah memberi izin dan mengaktifkan push.
          Jangan masukkan kode atau link hadiah rahasia di sini.
        </p>
      </form>

      <div className="stack">
        <h2 className="section-title">Riwayat</h2>
        {items.length === 0 && <p className="muted">Belum ada notifikasi.</p>}
        {items.map((n) => (
          <div className="card" key={n.id}>
            <div className="row space">
              <span className="badge">{n.category}</span>
              <span className="small">{formatDate(n.createdAt)}</span>
            </div>
            <h3>{n.title}</h3>
            <p>{n.body}</p>
            <div style={{ marginTop: 12 }}>
              <button className="btn btn-danger" onClick={() => remove(n.id)}>Hapus</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
