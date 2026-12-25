"use client";


import { useDialogs } from "@/components/Dialogs";import { useCallback, useEffect, useState } from "react";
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
  ["live_chat", "Live Chat"],
  ["ticket_support", "Ticket Support"],
  ["payments", "Pembayaran"],
  ["partners_ib", "Partner / IB"],
  ["pdf_module", "PDF Module"],
  ["membership_vip", "Membership / VIP"],
  ["rewards_gacha", "Gacha & Rewards"],
  ["price_alert", "Price Alert"],
  ["market_analysis", "Market Analysis"],
];

export default function AdminNotificationsPage() {
  const dialogs = useDialogs();
  const a = useAdmin();
  const [items, setItems] = useState<N[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [testBusy, setTestBusy] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, string>>({});
  const [testTargetLevel, setTestTargetLevel] = useState("all");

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
    if (!(await dialogs.confirm("Kirim notifikasi ini ke inbox SEMUA pengguna?", {title:"Kirim pengumuman massal", confirmLabel:"Kirim ke semua"}))) return;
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
    const targetLabel = testTargetLevel === "all" ? "semua level" : `level ${testTargetLevel}`;
    if (!user || !(await dialogs.confirm(`Kirim push TEST kategori "${label}" ke ${targetLabel} yang memiliki token FCM aktif?`, {title:"Kirim push test", confirmLabel:"Kirim test"}))) return;
    setTestBusy(cat);
    setTestResults((current) => ({ ...current, [cat]: "" }));
    try {
      const result = await apiFetch<{
        eligibleTokens: number;
        sentCount: number;
        failedCount: number;
        cleanedTokens: number;
        inboxCreated: boolean;
        failureReasons?: { code: string; count: number }[];
        message?: string;
      }>(user, "/api/admin/notifications/test", {
        method: "POST",
        body: JSON.stringify({ category: cat, targetLevel: testTargetLevel }),
      });
      const reasons = result.failureReasons?.length
        ? ` • Alasan gagal: ${result.failureReasons.map((x) => `${x.code} (${x.count})`).join(", ")}`
        : "";
      const summary = `Target: ${targetLabel} • Inbox: ${result.inboxCreated ? "tersimpan (broadcast)" : "tidak dibuat (push khusus level)"} • FCM diterima: ${result.sentCount} • Gagal: ${result.failedCount} • Token aktif: ${result.eligibleTokens} • Token dibersihkan: ${result.cleanedTokens}${reasons}${result.message ? ` • ${result.message}` : ""}`;
      setTestResults((current) => ({ ...current, [cat]: summary }));
    } catch (err) {
      setTestResults((current) => ({ ...current, [cat]: `Gagal: ${(err as Error).message}` }));
    } finally {
      setTestBusy(null);
    }
  }

  async function remove(id: string) {
    if (!user || !(await dialogs.confirm("Hapus notifikasi ini dari semua inbox?", {title:"Hapus notifikasi", confirmLabel:"Hapus dari semua inbox"}))) return;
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
        <h3>Uji Push Notification</h3>
        <p className="small">
          Pilih target penerima sebelum menjalankan tes. Semua level membuat satu notifikasi [SYSTEM TEST] di inbox broadcast; tes level tertentu hanya mengirim push ke level terpilih dan tidak membuat inbox broadcast. Test tidak menjalankan aksi reward atau proses bisnis lain.
        </p>
        <label className="field">Target penerima
          <select value={testTargetLevel} onChange={(e) => setTestTargetLevel(e.target.value)} disabled={testBusy !== null}>
            <option value="all">Semua member &amp; level</option>
            <option value="member">Member</option>
            <option value="verified">Verified</option>
            <option value="vip">VIP</option>
          </select>
        </label>
        {CATS.map(([cat, label]) => (
          <div className="row space" key={cat}>
            <span>{label}</span>
            <div className="row">
              {testResults[cat] && <span className="small muted">{testResults[cat]}</span>}
              <button
                type="button"
                className="btn"
                disabled={testBusy !== null}
                onClick={() => testPush(cat, label)}
              >
                {testBusy === cat ? "Mengirim test..." : "Test"}
              </button>
            </div>
          </div>
        ))}
        <p className="small muted">Hasil test menampilkan jumlah token, status penerimaan FCM (bukan konfirmasi tampil di perangkat), alasan kegagalan, dan status penyimpanan inbox. Notifikasi test diberi label [SYSTEM TEST].</p>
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
