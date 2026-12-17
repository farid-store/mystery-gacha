"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/lib/auth/useAdmin";
import { apiFetch, formatDate } from "@/lib/api";

type Item = { uid: string; name: string | null; email: string | null; level: string; pushEnabled: boolean; tokenCount: number; updatedAt: string | null };
type Data = { items: Item[]; summary: { total: number; active: number; inactive: number }; truncated: boolean; scannedAt: string };

export default function PushMembersPage() {
  const a = useAdmin(), user = a.status === "admin" ? a.user : null;
  const [data, setData] = useState<Data | null>(null);
  const [q, setQ] = useState(""), [status, setStatus] = useState("all"), [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    if (!user) return;
    setBusy(true);
    try { setData(await apiFetch<Data>(user, "/api/admin/push-members?q=" + encodeURIComponent(q) + "&status=" + status)); }
    finally { setBusy(false); }
  }, [user, q, status]);
  useEffect(() => { void load().catch(() => {}); }, [load]);
  if (a.status === "loading") return <div className="skeleton" style={{height:220}} />;
  if (a.status !== "admin") return <p className="muted">Akses admin diperlukan.</p>;
  return <div className="stack">
    <div className="row space"><div><span className="gb-eyebrow">MEMBER ENGAGEMENT</span><h1>Status Push Notification</h1><p className="small">Status berdasarkan token FCM yang tersimpan pada akun member.</p></div><Link href="/dashboard" className="btn btn-sm">← Dashboard</Link></div>
    <div className="grid">
      <div className="stat"><b>{data?.summary.total ?? "—"}</b><span>Member terdata</span></div>
      <div className="stat"><b>{data?.summary.active ?? "—"}</b><span>Push aktif</span></div>
      <div className="stat"><b>{data?.summary.inactive ?? "—"}</b><span>Belum terdaftar</span></div>
    </div>
    <section className="card stack">
      <div className="row">
        <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Cari nama, email, atau UID" />
        <select value={status} onChange={e=>setStatus(e.target.value)}><option value="all">Semua status</option><option value="active">Push aktif</option><option value="inactive">Belum aktif</option></select>
        <button className="btn btn-primary" onClick={()=>void load()} disabled={busy}>{busy?"Memuat…":"Muat ulang"}</button>
      </div>
      {data?.truncated && <p className="small muted">Inventaris dibatasi 1.000 akun pertama. Gunakan pencarian untuk menemukan member tertentu.</p>}
      {data?.items.map(m=><div className="gb-list-row" key={m.uid}>
        <div><b>{m.name || m.email || m.uid}</b><span className="gb-muted">{m.email || m.uid} · {m.level.toUpperCase()}</span><span className="gb-muted">{m.tokenCount} token · diperbarui {m.updatedAt ? formatDate(m.updatedAt) : "belum pernah"}</span></div>
        <span className={"badge " + (m.pushEnabled ? "badge-active" : "badge-scheduled")}>{m.pushEnabled ? "Aktif" : "Belum aktif"}</span>
      </div>)}
      {data?.items.length===0 && <p className="muted">Tidak ada member yang cocok.</p>}
      <p className="small muted">Catatan: daftar ini menunjukkan token FCM yang tersimpan, bukan konfirmasi bahwa perangkat sedang online atau izin browser masih aktif. Token tidak valid akan dibersihkan saat pengiriman push berikutnya.</p>
    </section>
  </div>;
}
