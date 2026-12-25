"use client";


import { useDialogs } from "@/components/Dialogs";import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/lib/auth/useAdmin";
import { useToast } from "@/components/Toast";
import { apiFetch, formatDate } from "@/lib/api";

type Sub = {
  id: string;
  userEmail: string | null;
  partnerName: string;
  partnerKind: string;
  depositAmount: number | null;
  tradingVolume: number | null;
  partnerClick: { id?: string; at?: string } | null;
  accountNo: string;
  serverName: string;
  note: string;
  status: string;
  reviewReason: string;
  createdAt: string;
};
type Partner = {
  id: string;
  name: string;
  kind: string;
  active: boolean;
  grantLevel: string;
  grantDays: number;
  bonusCredits: number;
  clicks: number;
  tagline?: string;
  code?: string;
  url?: string;
  logo?: string;
  instructions?: string;
};

export default function AdminIbPage() {
  const dialogs = useDialogs();
  const a = useAdmin();
  const toast = useToast();
  const [tab, setTab] = useState<"queue" | "partners">("queue");
  const [pending, setPending] = useState<Sub[]>([]);
  const [recent, setRecent] = useState<Sub[]>([]);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [kind, setKind] = useState<"broker" | "prop">("broker");
  const [url, setUrl] = useState("");
  const [tagline, setTagline] = useState("");
  const [code, setCode] = useState("");
  const [logo, setLogo] = useState("");
  const [instructions, setInstructions] = useState("");
  const [grantLevel, setGrantLevel] = useState<"verified" | "vip">("verified");
  const [grantDays, setGrantDays] = useState("0");
  const [bonus, setBonus] = useState("0");
  const [editingId, setEditingId] = useState<string | null>(null);

  const user = a.status === "admin" ? a.user : null;

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const [q, p] = await Promise.all([
        apiFetch<{ pending: Sub[]; recent: Sub[] }>(user, "/api/admin/ib"),
        apiFetch<{ items: Partner[] }>(user, "/api/admin/partners"),
      ]);
      setPending(q.pending);
      setRecent(q.recent);
      setPartners(p.items);
    } catch (e) {
      toast((e as Error).message, "err");
    }
  }, [user, toast]);

  useEffect(() => {
    load();
  }, [load]);

  async function decide(id: string, decision: "approve" | "reject") {
    if (!user) return;
    setBusy(id);
    try {
      await apiFetch(user, "/api/admin/ib", {
        method: "POST",
        body: JSON.stringify({ id, decision, reason: reasons[id] ?? "" }),
      });
      toast(decision === "approve" ? "Disetujui ✅ Level member naik." : "Ditolak.", "ok");
    } catch (e) {
      toast((e as Error).message, "err");
    } finally {
      setBusy(null);
      load();
    }
  }

  function resetPartnerForm() {
    setEditingId(null);
    setName(""); setKind("broker"); setUrl(""); setTagline(""); setCode("");
    setLogo(""); setInstructions(""); setGrantLevel("verified");
    setGrantDays("0"); setBonus("0");
  }

  function editPartner(p: Partner) {
    setEditingId(p.id);
    setName(p.name ?? "");
    setKind(p.kind === "prop" ? "prop" : "broker");
    setUrl(p.url ?? "");
    setTagline(p.tagline ?? "");
    setCode(p.code ?? "");
    setLogo(p.logo ?? "");
    setInstructions(p.instructions ?? "");
    setGrantLevel(p.grantLevel === "vip" ? "vip" : "verified");
    setGrantDays(String(p.grantDays ?? 0));
    setBonus(String(p.bonusCredits ?? 0));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function addPartner() {
    if (!user) return;
    if (!name.trim()) return toast("Isi nama partner.", "err");
    if (!url.trim()) return toast("Isi link IB (https://...).", "err");
    setBusy("add");
    try {
      await apiFetch(user, "/api/admin/partners", {
        method: editingId ? "PATCH" : "POST",
        body: JSON.stringify({ ...(editingId ? { id: editingId } : {}), name, kind, url, tagline, code, logo, instructions, grantLevel, grantDays, bonusCredits: bonus }),
      });
      toast(editingId ? "Perubahan partner berhasil disimpan." : "Partner ditambahkan.", "ok");
      resetPartnerForm();
      load();
    } catch (e) {
      toast((e as Error).message, "err");
    } finally {
      setBusy(null);
    }
  }

  async function toggle(p: Partner) {
    if (!user) return;
    try {
      await apiFetch(user, "/api/admin/partners", { method: "PATCH", body: JSON.stringify({ id: p.id, active: !p.active }) });
      load();
    } catch (e) {
      toast((e as Error).message, "err");
    }
  }

  async function remove(p: Partner) {
    if (!user || !(await dialogs.confirm(`Hapus partner ${p.name}?`, {title:"Hapus partner", confirmLabel:"Hapus"}))) return;
    try {
      await apiFetch(user, `/api/admin/partners?id=${encodeURIComponent(p.id)}`, { method: "DELETE" });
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
        <h1>🤝 IB &amp; Partner</h1>
        <Link href="/dashboard" className="btn btn-sm">← Dashboard</Link>
      </div>

      <div className="chips">
        <button className={`chip ${tab === "queue" ? "on" : ""}`} onClick={() => setTab("queue")}>
          Antrean verifikasi {pending.length > 0 && <span className="badge" style={{ marginBottom: 0 }}>{pending.length}</span>}
        </button>
        <button className={`chip ${tab === "partners" ? "on" : ""}`} onClick={() => setTab("partners")}>Partner</button>
      </div>

      {tab === "queue" && (
        <>
          {pending.length === 0 && <div className="card"><p>Tidak ada pengajuan yang menunggu. 🎉</p></div>}
          <div className="stack">
            {pending.map((s) => (
              <div className="card stack" key={s.id} style={{ gap: 10 }}>
                <div className="row space">
                  <h3 style={{ margin: 0 }}>{s.partnerName} · <code>{s.accountNo}</code></h3>
                  <span className="small" style={{ margin: 0 }}>{formatDate(s.createdAt)}</span>
                </div>
                <p className="small" style={{ margin: 0 }}>
                  {s.userEmail ?? "-"}{s.serverName ? ` · server ${s.serverName}` : ""}
                </p>
                {s.partnerKind === "broker" && <p className="small" style={{ margin: 0 }}>Deposit dilaporkan: USD {Number(s.depositAmount ?? 0).toLocaleString("en-US")} · Volume dilaporkan: {Number(s.tradingVolume ?? 0).toLocaleString("en-US")} lot</p>}
                {s.note && <p>{s.note}</p>}
                <p className="small" style={{ margin: 0 }}>Klik partner tercatat: {s.partnerClick?.id ? "sesuai partner pengajuan" : "tidak ada snapshot (pengajuan lama)"}. Verifikasi pembelian funded / deposit / volume melalui portal partner sebelum menyetujui.</p>
                <input
                  value={reasons[s.id] ?? ""}
                  maxLength={300}
                  placeholder="Alasan (opsional, dikirim ke member bila ditolak)"
                  onChange={(e) => setReasons({ ...reasons, [s.id]: e.target.value })}
                />
                <div className="row">
                  <button className="btn btn-primary" disabled={busy === s.id} onClick={() => decide(s.id, "approve")}>✅ Setujui</button>
                  <button className="btn btn-danger" disabled={busy === s.id} onClick={() => decide(s.id, "reject")}>Tolak</button>
                </div>
              </div>
            ))}
          </div>

          {recent.length > 0 && (
            <>
              <h2 className="section-title">Terakhir diproses</h2>
              <div className="stack">
                {recent.map((s) => (
                  <div className="card row space" key={s.id}>
                    <div>
                      <b>{s.partnerName} · {s.accountNo}</b>
                      <p className="small" style={{ margin: 0 }}>{s.userEmail ?? "-"}{s.reviewReason ? ` · ${s.reviewReason}` : ""}</p>
                    </div>
                    <span className={`badge ${s.status === "approved" ? "badge-active" : ""}`} style={{ marginBottom: 0 }}>
                      {s.status === "approved" ? "Disetujui" : "Ditolak"}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {tab === "partners" && (
        <>
          <div className="card stack">
            <div className="row space"><h3>{editingId ? "Edit partner" : "Tambah partner"}</h3>{editingId && <button type="button" className="btn btn-sm" onClick={resetPartnerForm}>Batal edit</button>}</div>
            <div className="chips">
              <button className={`chip ${kind === "broker" ? "on" : ""}`} onClick={() => setKind("broker")}>Broker</button>
              <button className={`chip ${kind === "prop" ? "on" : ""}`} onClick={() => setKind("prop")}>Prop Firm</button>
            </div>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Nama (mis. nama broker)" />
            <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Link IB/afiliasi (https://...)" />
            <input value={tagline} onChange={(e) => setTagline(e.target.value)} maxLength={120} placeholder="Keunggulan singkat (opsional)" />
            <div className="grid">
              <input value={code} onChange={(e) => setCode(e.target.value)} maxLength={40} placeholder="Kode promo (opsional)" />
              <input value={logo} onChange={(e) => setLogo(e.target.value)} placeholder="URL logo https (opsional)" />
            </div>
            <textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} maxLength={500} rows={2} placeholder="Petunjuk untuk member (mis. daftar lewat link, lalu kirim nomor akun MT5)" />

            <div className="field">Level yang diberikan saat disetujui
              <div className="chips">
                <button className={`chip ${grantLevel === "verified" ? "on" : ""}`} onClick={() => setGrantLevel("verified")}>🥈 Verified</button>
                <button className={`chip ${grantLevel === "vip" ? "on" : ""}`} onClick={() => setGrantLevel("vip")}>👑 VIP</button>
              </div>
            </div>
            <div className="grid">
              <label className="field">Masa berlaku (hari, 0 = permanen)
                <input type="number" min={0} value={grantDays} onChange={(e) => setGrantDays(e.target.value)} />
              </label>
              <label className="field">Bonus kredit saat disetujui
                <input type="number" min={0} value={bonus} onChange={(e) => setBonus(e.target.value)} />
              </label>
            </div>
            <div><button className="btn btn-primary btn-lg" disabled={busy === "add"} onClick={addPartner}>{busy === "add" ? "Menyimpan..." : editingId ? "Simpan perubahan" : "Tambah partner"}</button></div>
          </div>

          {partners.length === 0 && <p className="muted">Belum ada partner.</p>}
          <div className="stack">
            {partners.map((p) => (
              <div className="card stack" key={p.id} style={{ gap: 8, opacity: p.active ? 1 : 0.6 }}>
                <div className="row space">
                  <h3 style={{ margin: 0 }}>{p.name} <span className="small">({p.kind === "prop" ? "Prop Firm" : "Broker"})</span></h3>
                  <span className={`badge ${p.active ? "badge-active" : ""}`} style={{ marginBottom: 0 }}>{p.active ? "Aktif" : "Nonaktif"}</span>
                </div>
                <p className="small" style={{ margin: 0 }}>
                  Beri {p.grantLevel}{p.grantDays > 0 ? ` ${p.grantDays} hari` : " permanen"} · bonus {p.bonusCredits} kredit · {p.clicks ?? 0} klik
                </p>
                <div className="row">
                  <button className="btn btn-sm" onClick={() => editPartner(p)}>Edit</button>
                  <button className="btn btn-sm" onClick={() => toggle(p)}>{p.active ? "Nonaktifkan" : "Aktifkan"}</button>
                  <button className="btn btn-sm btn-danger" onClick={() => remove(p)}>Hapus</button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
