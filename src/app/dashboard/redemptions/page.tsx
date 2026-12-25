"use client";


import { useDialogs } from "@/components/Dialogs";import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/lib/auth/useAdmin";
import { useToast } from "@/components/Toast";
import { apiFetch } from "@/lib/api";
import type { Rarity } from "@/lib/gacha-constants";

type Entry = { id: string; title: string; rarity: Rarity };
type Pkg = { id: string; name: string; pool: Entry[] };
type Rew = { id: string; title: string; stock: number; claimed: number };
type Red = {
  id: string;
  title: string;
  type: string;
  packageName: string;
  entryTitle: string | null;
  count: number | null;
  rewardLabel: string;
  status: string;
  claimedCount: number;
};

const STATUS_LABEL: Record<string, string> = { draft: "Draft", active: "Aktif", archived: "Arsip" };

export default function AdminRedemptionsPage() {
  const dialogs = useDialogs();
  const a = useAdmin();
  const toast = useToast();
  const [pkgs, setPkgs] = useState<Pkg[]>([]);
  const [rews, setRews] = useState<Rew[]>([]);
  const [items, setItems] = useState<Red[]>([]);
  const [busy, setBusy] = useState(false);

  const [kind, setKind] = useState<"card" | "set">("card");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [rewardLabel, setRewardLabel] = useState("");
  const [packageId, setPackageId] = useState("");
  const [entryId, setEntryId] = useState("");
  const [count, setCount] = useState("1");
  const [rewardId, setRewardId] = useState("");

  const user = a.status === "admin" ? a.user : null;

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const [p, r, red] = await Promise.all([
        apiFetch<{ items: Pkg[] }>(user, "/api/admin/gacha"),
        apiFetch<{ items: Rew[] }>(user, "/api/admin/rewards"),
        apiFetch<{ items: Red[] }>(user, "/api/admin/redemptions"),
      ]);
      setPkgs(p.items);
      setRews(r.items);
      setItems(red.items);
    } catch (e) {
      toast((e as Error).message, "err");
    }
  }, [user, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const pkg = pkgs.find((p) => p.id === packageId);

  async function save(status: "draft" | "active") {
    if (!user) return;
    if (!title.trim()) return toast("Isi judulnya dulu.", "err");
    if (!packageId) return toast("Pilih paket.", "err");
    if (kind === "card" && !entryId) return toast("Pilih kartunya.", "err");
    if (!rewardId) return toast("Pilih hadiah.", "err");
    setBusy(true);
    try {
      await apiFetch(user, "/api/admin/redemptions", {
        method: "POST",
        body: JSON.stringify({
          type: kind, title, description, rewardLabel, packageId, rewardId, status,
          ...(kind === "card" ? { entryId, count } : {}),
        }),
      });
      toast(status === "active" ? "Penukaran terbit! 🎉" : "Draft disimpan.", "ok");
      setTitle(""); setDescription(""); setRewardLabel(""); setEntryId(""); setCount("1");
      load();
    } catch (e) {
      toast((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(id: string, status: string) {
    if (!user) return;
    try {
      await apiFetch(user, "/api/admin/redemptions", { method: "PATCH", body: JSON.stringify({ id, status }) });
      load();
    } catch (e) {
      toast((e as Error).message, "err");
    }
  }

  async function remove(id: string) {
    if (!user || !(await dialogs.confirm("Hapus penukaran ini?", {title:"Hapus penukaran", confirmLabel:"Hapus"}))) return;
    try {
      await apiFetch(user, `/api/admin/redemptions?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      load();
    } catch (e) {
      toast((e as Error).message, "err");
    }
  }

  if (a.status === "loading") return <div className="skeleton" style={{ height: 300 }} />;
  if (a.status === "anon") return <p className="muted">Silakan masuk terlebih dahulu.</p>;
  if (a.status === "denied") return <div className="card"><h3>Akses ditolak</h3></div>;
  if (a.status === "error") return <p className="muted">Error: {a.message}</p>;

  return (
    <div className="stack">
      <div className="row space">
        <h1>🔁 Penukaran Kartu</h1>
        <Link href="/dashboard" className="btn btn-sm">← Dashboard</Link>
      </div>

      <div className="card stack">
        <div className="step"><b>1</b> Syarat</div>
        <div className="chips">
          <button className={`chip ${kind === "card" ? "on" : ""}`} onClick={() => setKind("card")}>🃏 Punya kartu tertentu</button>
          <button className={`chip ${kind === "set" ? "on" : ""}`} onClick={() => setKind("set")}>🏆 Lengkapi semua kartu paket (bonus set)</button>
        </div>
        <label className="field">Paket
          <select value={packageId} onChange={(e) => { setPackageId(e.target.value); setEntryId(""); }}>
            <option value="">Pilih paket…</option>
            {pkgs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        {kind === "card" && (
          <div className="grid">
            <label className="field">Kartu
              <select value={entryId} onChange={(e) => setEntryId(e.target.value)} disabled={!pkg}>
                <option value="">Pilih kartu…</option>
                {pkg?.pool.map((e) => <option key={e.id} value={e.id}>{e.title} ({e.rarity})</option>)}
              </select>
            </label>
            <label className="field">Jumlah yang harus dimiliki
              <input type="number" min={1} value={count} onChange={(e) => setCount(e.target.value)} />
            </label>
          </div>
        )}
        <p className="small">Kepemilikan diperiksa server dari riwayat undian. Kartu tidak berkurang saat ditukar, dan satu pengguna hanya bisa menukar sekali.</p>
      </div>

      <div className="card stack">
        <div className="step"><b>2</b> Hadiah &amp; tampilan</div>
        <label className="field">Hadiah rahasia (dari menu Hadiah)
          <select value={rewardId} onChange={(e) => setRewardId(e.target.value)}>
            <option value="">Pilih hadiah…</option>
            {rews.map((r) => <option key={r.id} value={r.id}>{r.title} (sisa {Math.max(r.stock - r.claimed, 0)})</option>)}
          </select>
        </label>
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} placeholder="Judul (mis. Tukar Mahkota Emas)" />
        <input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} placeholder="Deskripsi (opsional)" />
        <input value={rewardLabel} onChange={(e) => setRewardLabel(e.target.value)} maxLength={100} placeholder="Label hadiah yang tampil publik (mis. Voucher spesial)" />
      </div>

      <div className="card stack">
        <div className="step"><b>3</b> Terbitkan</div>
        <div className="row">
          <button className="btn btn-primary btn-lg" disabled={busy} onClick={() => save("active")}>🚀 Terbitkan</button>
          <button className="btn" disabled={busy} onClick={() => save("draft")}>Simpan draft</button>
        </div>
      </div>

      <h2 className="section-title">Daftar penukaran</h2>
      {items.length === 0 && <p className="muted">Belum ada penukaran.</p>}
      <div className="stack">
        {items.map((r) => (
          <div className="card stack" key={r.id} style={{ gap: 10 }}>
            <div className="row space">
              <h3 style={{ margin: 0 }}>{r.title}</h3>
              <div className="chips">
                {(["draft", "active", "archived"] as const).map((s) => (
                  <button key={s} className={`chip ${r.status === s ? "on" : ""}`} onClick={() => r.status !== s && changeStatus(r.id, s)}>
                    {STATUS_LABEL[s]}
                  </button>
                ))}
              </div>
            </div>
            <p className="small" style={{ margin: 0 }}>
              {r.type === "set" ? `Lengkapi paket ${r.packageName}` : `${r.count}× "${r.entryTitle}" (${r.packageName})`}
              {r.rewardLabel ? ` → ${r.rewardLabel}` : ""} · {r.claimedCount} sudah menukar
            </p>
            <div><button className="btn btn-sm btn-danger" onClick={() => remove(r.id)}>Hapus</button></div>
          </div>
        ))}
      </div>
    </div>
  );
}
