"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/lib/auth/useAdmin";
import { apiFetch } from "@/lib/api";
import { MODULES } from "@/terminal/meta";
import { LEVELS, type LevelKey } from "@/lib/brand";
import { Icon } from "@/components/Icon";

export default function TradingToolAccessPage() {
  const admin = useAdmin();
  const user = admin.status === "admin" ? admin.user : null;
  const [levels, setLevels] = useState<Record<string, LevelKey>>({});
  const [enabled, setEnabled] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!user) return;
    apiFetch<{ minLevels: Record<string, LevelKey>; enabled: Record<string, boolean> }>(user, "/api/admin/trading-tools")
      .then((data) => { setLevels(data.minLevels); setEnabled(data.enabled); })
      .catch((e) => setMessage((e as Error).message));
  }, [user]);

  async function save() {
    if (!user) return;
    setBusy(true); setMessage("");
    try {
      const data = await apiFetch<{ minLevels: Record<string, LevelKey>; enabled: Record<string, boolean> }>(user, "/api/admin/trading-tools", {
        method: "PUT", body: JSON.stringify({ minLevels: levels, enabled }),
      });
      setLevels(data.minLevels);
      setEnabled(data.enabled);
      setMessage("Pengaturan alat trading berhasil disimpan.");
    } catch (e) { setMessage((e as Error).message); }
    finally { setBusy(false); }
  }

  if (admin.status === "loading") return <p className="muted">Memeriksa akses...</p>;
  if (admin.status === "anon") return <p className="muted">Silakan masuk terlebih dahulu.</p>;
  if (admin.status === "denied") return <div className="card"><h3>Akses ditolak</h3></div>;
  if (admin.status === "error") return <p className="muted">Error: {admin.message}</p>;

  return <div className="stack">
    <div className="row space"><div><h1>Pengaturan Akses Alat Trading</h1><p className="small">Atur level minimum dan tampil/sembunyikan alat. Pengaturan yang sama dipakai homepage, slider, tabel level, halaman Alat Trading, dan pemeriksaan akses server.</p></div><Link href="/dashboard" className="btn">Kembali</Link></div>
    <section className="card stack">
      {MODULES.filter((m) => m.ready).map((mod) => <div className="row space" key={mod.key} style={{ gap: 16, padding: "10px 0", borderBottom: "1px solid var(--border, #293246)" }}>
        <div style={{ minWidth: 0 }}><b>{mod.title}</b><p className="small">{mod.desc}</p></div>
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}><label className="small" style={{ display: "flex", alignItems: "center", gap: 7, whiteSpace: "nowrap" }}><input type="checkbox" checked={enabled[mod.key] ?? Boolean(mod.ready)} onChange={(e) => setEnabled((s) => ({ ...s, [mod.key]: e.target.checked }))} /> Tampilkan</label><label className="field" style={{ width: 150, flex: "0 0 150px" }}>Akses minimum
          <select value={levels[mod.key] ?? mod.minLevel} onChange={(e) => setLevels((s) => ({ ...s, [mod.key]: e.target.value as LevelKey }))}>
            {LEVELS.map((level) => <option key={level.key} value={level.key}>{level.name}</option>)}
          </select>
        </label></div>
      </div>)}
      <div className="row" style={{ alignItems: "center", flexWrap: "wrap" }}><button className="btn btn-primary" disabled={busy || Object.keys(levels).length === 0} onClick={save}>{busy ? "Menyimpan..." : "Simpan Pengaturan"}</button>{message && <span className="small">{message}</span>}</div>
    </section>
    <p className="small"><Icon name="shield-check" size={14} /> Akses diverifikasi kembali di server. Admin tetap dapat membuka semua alat; mode "Lihat sebagai" mengikuti level yang dipilih.</p>
  </div>;
}
