"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useToast } from "@/components/Toast";
import { apiFetch, formatDate } from "@/lib/api";
import { BRAND, LEVELS, LEVEL_RANK, levelInfo, type LevelKey } from "@/lib/brand";

type Me = {
  level: LevelKey;
  levelExpiresAt: string | null;
  credits: number;
  ib: { pending: number; approved: number };
};
type Partner = {
  id: string;
  name: string;
  kind: string;
  url: string;
  tagline: string;
  code: string;
  logo: string;
  instructions: string;
  grantLevel: string;
};
type Sub = { id: string; partnerName: string; accountNo: string; status: string; reason: string; createdAt: string };

const STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: "Menunggu", cls: "badge-scheduled" },
  approved: { label: "Disetujui", cls: "badge-active" },
  rejected: { label: "Ditolak", cls: "" },
};

export default function MemberPage() {
  const { user, loading, login } = useAuth();
  const toast = useToast();

  const [me, setMe] = useState<Me | null>(null);
  const [partners, setPartners] = useState<Partner[] | null>(null);
  const [subs, setSubs] = useState<Sub[]>([]);
  const [busy, setBusy] = useState(false);

  const [partnerId, setPartnerId] = useState("");
  const [accountNo, setAccountNo] = useState("");
  const [serverName, setServerName] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    fetch("/api/member/partners")
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d: { items: Partner[] }) => setPartners(d.items))
      .catch(() => setPartners([]));
  }, []);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const [m, s] = await Promise.all([
        apiFetch<Me>(user, "/api/member/me"),
        apiFetch<{ items: Sub[] }>(user, "/api/member/ib"),
      ]);
      setMe(m);
      setSubs(s.items);
    } catch (e) {
      toast((e as Error).message, "err");
    }
  }, [user, toast]);

  useEffect(() => {
    load();
  }, [load]);

  function openPartner(p: Partner) {
    // buka dulu (agar tidak diblokir popup), hitung klik sesudahnya
    window.open(p.url, "_blank", "noopener,noreferrer");
    setPartnerId(p.id);
    const body = JSON.stringify({ id: p.id });
    if (user) apiFetch(user, "/api/member/partners", { method: "POST", body }).catch(() => {});
    else fetch("/api/member/partners", { method: "POST", headers: { "Content-Type": "application/json" }, body }).catch(() => {});
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast("Kode disalin 📋", "ok");
    } catch {
      toast("Gagal menyalin.", "err");
    }
  }

  async function submit() {
    if (!user) return;
    if (!partnerId) return toast("Pilih broker/partner dulu.", "err");
    if (!accountNo.trim()) return toast("Isi nomor akun dulu.", "err");
    setBusy(true);
    try {
      await apiFetch(user, "/api/member/ib", {
        method: "POST",
        body: JSON.stringify({ partnerId, accountNo, serverName, note }),
      });
      toast("Pengajuan terkirim. Admin akan memeriksa ⏳", "ok");
      setAccountNo(""); setServerName(""); setNote("");
      load();
    } catch (e) {
      toast((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  const level: LevelKey = me?.level ?? "member";
  const info = levelInfo(level);
  const next = LEVELS.find((l) => LEVEL_RANK[l.key] > LEVEL_RANK[level]);

  return (
    <div className="stack">
      <div>
        <h1>{BRAND.name} · {BRAND.suffix}</h1>
        <p className="small" style={{ marginTop: 2 }}>{BRAND.tagline}</p>
      </div>

      {/* kartu level */}
      {loading ? (
        <div className="skeleton" style={{ height: 150 }} />
      ) : !user ? (
        <div className="card stack" style={{ textAlign: "center" }}>
          <div style={{ fontSize: 44 }}>👑</div>
          <h2>Jadi member</h2>
          <p>Masuk dengan Google untuk mulai, lalu naikkan levelmu lewat verifikasi akun broker.</p>
          <div><button className="btn btn-primary btn-lg" onClick={login}>Masuk dengan Google</button></div>
        </div>
      ) : (
        <div className="card stack" style={{ borderColor: info.color }}>
          <div className="row space">
            <div className="row" style={{ gap: 12, flexWrap: "nowrap" }}>
              <span style={{ fontSize: 40 }}>{info.icon}</span>
              <div>
                <h2 style={{ margin: 0 }}>Level {info.name}</h2>
                <p className="small" style={{ margin: 0 }}>
                  {me?.levelExpiresAt && level !== "member"
                    ? `Berlaku sampai ${formatDate(me.levelExpiresAt)}`
                    : level === "member" ? "Level awal" : "Tanpa batas waktu"}
                </p>
              </div>
            </div>
            <span className="pill">💎 {me?.credits ?? "…"}</span>
          </div>
          {next ? (
            <p>
              Naik ke <b style={{ color: next.color }}>{next.icon} {next.name}</b>: {next.how}
            </p>
          ) : (
            <p>Kamu sudah di level tertinggi. 🎉</p>
          )}
          {me && me.ib.pending > 0 && (
            <span className="badge badge-scheduled" style={{ marginBottom: 0, justifySelf: "start" }}>
              ⏳ {me.ib.pending} pengajuan menunggu verifikasi
            </span>
          )}
        </div>
      )}

      {/* perbandingan level */}
      <div className="grid">
        {LEVELS.map((l) => {
          const mine = user && l.key === level;
          return (
            <div className="card stack" key={l.key} style={{ gap: 8, borderColor: mine ? l.color : undefined }}>
              <div className="row space">
                <h3 style={{ margin: 0 }}>{l.icon} {l.name}</h3>
                {mine && <span className="badge badge-active" style={{ marginBottom: 0 }}>Levelmu</span>}
              </div>
              <p className="small" style={{ margin: 0 }}>{l.how}</p>
              <ul style={{ paddingLeft: 18, display: "grid", gap: 4 }}>
                {l.perks.map((p) => (
                  <li key={p} style={{ color: "var(--muted)", fontSize: 13 }}>{p}</li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      {/* partner */}
      <div className="stack">
        <h2 className="section-title">Naik level lewat partner</h2>
        <ol style={{ paddingLeft: 18, display: "grid", gap: 4, color: "var(--muted)", fontSize: 13 }}>
          <li>Buka akun broker/prop firm lewat tombol di bawah.</li>
          <li>Setelah akun aktif, kirim nomor akunmu di form di bawah kartu.</li>
          <li>Admin memeriksa di portal IB, lalu levelmu naik otomatis.</li>
        </ol>

        {partners === null && <div className="skeleton" style={{ height: 120 }} />}
        {partners && partners.length === 0 && (
          <div className="card"><p>Belum ada partner yang aktif. Cek lagi nanti.</p></div>
        )}
        <div className="grid">
          {(partners ?? []).map((p) => (
            <div className="card stack" key={p.id} style={{ gap: 10 }}>
              <div className="row" style={{ gap: 12, flexWrap: "nowrap" }}>
                {p.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.logo} alt="" width={44} height={44} style={{ borderRadius: 10, objectFit: "cover", background: "#fff" }} referrerPolicy="no-referrer" />
                ) : (
                  <span style={{ width: 44, height: 44, borderRadius: 10, background: "var(--panel-3)", display: "grid", placeItems: "center", fontWeight: 900 }}>
                    {p.name.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <div>
                  <h3 style={{ margin: 0 }}>{p.name}</h3>
                  <p className="small" style={{ margin: 0 }}>{p.kind === "prop" ? "Prop Firm" : "Broker"} · beri level {levelInfo(p.grantLevel).name}</p>
                </div>
              </div>
              {p.tagline && <p>{p.tagline}</p>}
              {p.instructions && <p className="small" style={{ margin: 0 }}>{p.instructions}</p>}
              {p.code && (
                <div className="card row space" style={{ background: "var(--panel-2)", padding: 10 }}>
                  <span className="small" style={{ margin: 0 }}>Kode promo: <b style={{ color: "var(--text)" }}>{p.code}</b></span>
                  <button className="btn btn-sm" onClick={() => copy(p.code)}>Salin</button>
                </div>
              )}
              <button className="btn btn-primary" onClick={() => openPartner(p)}>
                Buka akun lewat link ↗
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* form verifikasi */}
      {user && partners && partners.length > 0 && (
        <div className="card stack">
          <h2>Sudah punya akun? Kirim untuk verifikasi</h2>
          <label className="field">Partner
            <select value={partnerId} onChange={(e) => setPartnerId(e.target.value)}>
              <option value="">Pilih partner…</option>
              {partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <div className="grid">
            <label className="field">Nomor akun (login MT5)
              <input value={accountNo} onChange={(e) => setAccountNo(e.target.value)} maxLength={32} inputMode="numeric" placeholder="mis. 12345678" />
            </label>
            <label className="field">Server (opsional)
              <input value={serverName} onChange={(e) => setServerName(e.target.value)} maxLength={60} placeholder="mis. Exness-Real" />
            </label>
          </div>
          <label className="field">Catatan (opsional)
            <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} rows={2} placeholder="mis. email yang dipakai mendaftar" />
          </label>
          <div><button className="btn btn-primary btn-lg" disabled={busy} onClick={submit}>{busy ? "Mengirim..." : "Kirim untuk verifikasi"}</button></div>
          <p className="small">Jangan pernah mengirim password trading atau investor password ke siapa pun. Nomor akun saja sudah cukup.</p>
        </div>
      )}

      {subs.length > 0 && (
        <div className="stack">
          <h2 className="section-title">Status pengajuan</h2>
          {subs.map((s) => {
            const st = STATUS[s.status] ?? { label: s.status, cls: "" };
            return (
              <div className="card row space" key={s.id}>
                <div>
                  <h3 style={{ margin: 0 }}>{s.partnerName} · {s.accountNo}</h3>
                  <p className="small" style={{ margin: 0 }}>
                    {formatDate(s.createdAt)}{s.reason ? ` · ${s.reason}` : ""}
                  </p>
                </div>
                <span className={`badge ${st.cls}`} style={{ marginBottom: 0 }}>{st.label}</span>
              </div>
            );
          })}
        </div>
      )}

      <div className="row">
        <a className="btn" href={BRAND.terminalUrl} target="_blank" rel="noopener noreferrer">🖥️ Buka Terminal</a>
        {BRAND.communityUrl && (
          <a className="btn" href={BRAND.communityUrl} target="_blank" rel="noopener noreferrer">💬 Gabung komunitas</a>
        )}
      </div>

      <p className="small">{BRAND.disclaimer}</p>
    </div>
  );
}
