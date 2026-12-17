"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/lib/auth/useAdmin";
import { apiFetch, formatDate } from "@/lib/api";
import { Icon } from "@/components/Icon";

type Item = {
  id: string;
  requestId: string;
  category: string;
  title: string;
  userId: string;
  userEmail: string | null;
  status: "approved" | "rejected" | "changed";
  createdAt: string;
  reviewedAt: string;
  reviewedBy: string;
  reason: string;
  detail: string;
};

type Filter = "all" | "approved" | "rejected" | "changed";

const CATEGORY_LABELS: Record<string, string> = {
  partner: "IB & Partner",
  challenge: "Challenge",
  vip_indicator: "VIP Indicator",
  pdf_advance: "PDF Advance",
  member_level: "Level Member",
};

export default function VerificationHistoryPage() {
  const a = useAdmin();
  const [items, setItems] = useState<Item[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const user = a.status === "admin" ? a.user : null;

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch<{ items: Item[] }>(user, "/api/admin/verification-history");
      setItems(data.items);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { load(); }, [load]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return items.filter((item) => {
      if (filter !== "all" && item.status !== filter) return false;
      if (category !== "all" && item.category !== category) return false;
      if (!term) return true;
      return [item.title, item.userEmail, item.userId, item.requestId, item.reviewedBy, item.detail]
        .some((value) => String(value ?? "").toLowerCase().includes(term));
    });
  }, [items, filter, category, search]);

  const approved = items.filter((x) => x.status === "approved").length;
  const rejected = items.filter((x) => x.status === "rejected").length;
  const changed = items.filter((x) => x.status === "changed").length;

  if (a.status === "loading") return <div className="skeleton" style={{ height: 300 }} />;
  if (a.status === "anon") return <p className="muted">Silakan masuk terlebih dahulu.</p>;
  if (a.status === "denied") return <div className="card"><h3>Akses ditolak</h3></div>;
  if (a.status === "error") return <p className="muted">Error: {a.message}</p>;

  return (
    <div className="stack">
      <div className="row space">
        <div>
          <h1>Riwayat Verifikasi</h1>
          <p className="small">Catatan persetujuan, penolakan, dan perubahan level member.</p>
        </div>
        <Link href="/dashboard" className="btn btn-sm">← Dashboard</Link>
      </div>

      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))" }}>
        <div className="stat"><b>{approved}</b><span>Disetujui</span></div>
        <div className="stat"><b>{rejected}</b><span>Ditolak</span></div>
        <div className="stat"><b>{changed}</b><span>Perubahan level</span></div>
      </div>

      <div className="card stack">
        <div className="row space">
          <b>Filter riwayat</b>
          <button className="btn btn-sm" onClick={load} disabled={loading}>
            <Icon name="clock" size={15} /> {loading ? "Memuat..." : "Muat ulang"}
          </button>
        </div>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari email, nama fitur, Request ID, UID..." />
        <div className="grid">
          <label className="field">Status
            <select value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
              <option value="all">Semua status</option>
              <option value="approved">Disetujui</option>
              <option value="rejected">Ditolak</option>
              <option value="changed">Perubahan level</option>
            </select>
          </label>
          <label className="field">Jenis
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="all">Semua jenis</option>
              <option value="partner">IB & Partner</option>
              <option value="challenge">Challenge</option>
              <option value="vip_indicator">VIP Indicator</option>
              <option value="pdf_advance">PDF Advance</option>
              <option value="member_level">Perubahan level member</option>
            </select>
          </label>
        </div>
      </div>

      {error && <div className="card"><p>{error}</p></div>}
      <div className="row space">
        <h2 className="section-title">Catatan aktivitas</h2>
        <span className="small">{visible.length} catatan</span>
      </div>
      {visible.length === 0 && !loading && <div className="card"><p className="muted">Belum ada riwayat yang cocok dengan filter.</p></div>}
      <div className="stack">
        {visible.map((item) => (
          <article className="card stack" key={item.category + "-" + item.id} style={{ gap: 9 }}>
            <div className="row space">
              <div>
                <b>{item.title}</b>
                <p className="small" style={{ margin: "3px 0 0" }}>{CATEGORY_LABELS[item.category] ?? item.category}</p>
              </div>
              <span className={item.status === "approved" ? "badge badge-active" : "badge"} style={{ marginBottom: 0 }}>
                {item.status === "approved" ? "Disetujui" : item.status === "rejected" ? "Ditolak" : "Diubah admin"}
              </span>
            </div>
            <div className="small">
              <div>Member: <b>{item.userEmail ?? item.userId ?? "-"}</b></div>
              <div>Request ID: <code>{item.requestId}</code></div>
              {item.detail && <div>{item.detail}</div>}
            </div>
            <div className="row space" style={{ flexWrap: "wrap" }}>
              <span className="small">Diajukan: {formatDate(item.createdAt)}</span>
              <span className="small">Diproses: {formatDate(item.reviewedAt)}</span>
            </div>
            {item.reviewedBy && <p className="small" style={{ margin: 0 }}>Admin UID: <code>{item.reviewedBy}</code></p>}
            {item.reason && <p className="small" style={{ margin: 0 }}>Alasan: {item.reason}</p>}
          </article>
        ))}
      </div>
    </div>
  );
}
