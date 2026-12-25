"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useToast } from "@/components/Toast";
import { Icon, LevelBadge } from "@/components/Icon";
import { apiFetch, formatDate } from "@/lib/api";
import { BRAND, LEVELS, LEVEL_RANK, levelInfo, type LevelKey } from "@/lib/brand";
import type { Partner } from "@/lib/partner";

type Me = {
  level: LevelKey;
  levelExpiresAt: string | null;
  credits: number;
  ib: { pending: number; approved: number };
};
type Sub = { id: string; requestId?: string; featureType?: string; partnerName: string; accountNo: string; status: string; reason: string; createdAt: string; reviewedAt?: string | null };
type PdfItem = { id: string; title: string; tier: string; pageCount: number; accessible: boolean };
type Notice = { id: string; title: string; body: string; createdAt: string; read: boolean };
type RewardActivity = { id: string; packageName: string; reward: { title: string; rarity: string }; createdAt: string };
type SupportTicket = { id: string; subject: string; status: string; updatedAt: string; userUnread?: boolean };
type Redemption = { id: string; title: string; claimed: { claimedAt: string; rewardType: string | null; instructions: string } | null };
type PdfAccess = { starter: boolean; advance: boolean };

const STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: "Menunggu", cls: "badge-scheduled" },
  approved: { label: "Disetujui", cls: "badge-active" },
  rejected: { label: "Ditolak", cls: "" },
};

export default function MemberPage() {
  const { user, loading, login } = useAuth();
  const toast = useToast();

  const [me, setMe] = useState<Me | null>(null);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [subs, setSubs] = useState<Sub[]>([]);
  const [pdfAccess, setPdfAccess] = useState<PdfAccess>({ starter: false, advance: false });
  const [unread, setUnread] = useState(0);
  const [pdfItems, setPdfItems] = useState<PdfItem[]>([]);
  const [recentNotifications, setRecentNotifications] = useState<Notice[]>([]);
  const [rewardActivity, setRewardActivity] = useState<RewardActivity[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [redemptions, setRedemptions] = useState<Redemption[]>([]);
  const [busy, setBusy] = useState(false);
  const [need, setNeed] = useState<LevelKey | null>(null);

  const [partnerId, setPartnerId] = useState("");
  const [accountNo, setAccountNo] = useState("");
  const [serverName, setServerName] = useState("");
  const [note, setNote] = useState("");
  const [depositAmount, setDepositAmount] = useState("");
  const [tradingVolume, setTradingVolume] = useState("");

  useEffect(() => {
    const n = new URLSearchParams(window.location.search).get("butuh");
    if (n === "verified" || n === "vip") setNeed(n);
    fetch("/api/member/partners")
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d: { items: Partner[] }) => setPartners(d.items))
      .catch(() => setPartners([]));
  }, []);

  const load = useCallback(async () => {
    if (!user) return;
    // Keep the membership/level request independent: an unrelated widget failure
    // must never hide the user's actual VIP or Verified status.
    const results = await Promise.allSettled([
      apiFetch<Me>(user, "/api/member/me"),
      apiFetch<{ items: Sub[] }>(user, "/api/member/ib"),
      apiFetch<{ access: PdfAccess; items: PdfItem[] }>(user, "/api/member/pdf"),
      apiFetch<{ unread: number; items: Notice[] }>(user, "/api/notifications"),
      apiFetch<{ items: SupportTicket[] }>(user, "/api/member/support"),
      apiFetch<{ items: RewardActivity[] }>(user, "/api/gacha/history"),
      apiFetch<{ items: Redemption[] }>(user, "/api/redemptions"),
    ]);

    const failed: string[] = [];
    const [m, s, pdf, notifications, support, activity, redemptionsData] = results;
    if (m.status === "fulfilled") setMe(m.value);
    else { failed.push("level akun"); console.error("[member] gagal memuat level akun", m.reason); }
    if (s.status === "fulfilled") setSubs(s.value.items);
    else { failed.push("riwayat verifikasi"); console.error("[member] gagal memuat verifikasi", s.reason); }
    if (pdf.status === "fulfilled") { setPdfAccess(pdf.value.access); setPdfItems(pdf.value.items); }
    else { failed.push("PDF Module"); console.error("[member] gagal memuat PDF", pdf.reason); }
    if (notifications.status === "fulfilled") {
      setUnread(notifications.value.unread);
      setRecentNotifications(notifications.value.items.slice(0, 3));
    } else { failed.push("notifikasi"); console.error("[member] gagal memuat notifikasi", notifications.reason); }
    if (support.status === "fulfilled") setSupportTickets(support.value.items);
    else { failed.push("support"); console.error("[member] gagal memuat support", support.reason); }
    if (activity.status === "fulfilled") setRewardActivity(activity.value.items.slice(0, 3));
    else { failed.push("aktivitas reward"); console.error("[member] gagal memuat reward", activity.reason); }
    if (redemptionsData.status === "fulfilled") {
      setRedemptions(redemptionsData.value.items.filter((r) => r.claimed).sort((a, b) => String(b.claimed?.claimedAt).localeCompare(String(a.claimed?.claimedAt))).slice(0, 3));
    } else { failed.push("riwayat penukaran"); console.error("[member] gagal memuat penukaran", redemptionsData.reason); }
    if (failed.length) toast(`Sebagian data akun gagal dimuat: ${failed.join(", ")}. Coba muat ulang.`, "err");
  }, [user, toast]);

  useEffect(() => {
    load();
  }, [load]);

  async function submit() {
    if (!user) return;
    if (!partnerId) return toast("Pilih partner dulu.", "err");
    if (!accountNo.trim()) return toast("Isi nomor akun dulu.", "err");
    setBusy(true);
    try {
      await apiFetch(user, "/api/member/ib", {
        method: "POST",
        body: JSON.stringify({ partnerId, accountNo, serverName, note, depositAmount, tradingVolume }),
      });
      toast("Pengajuan terkirim. Admin akan memeriksanya.", "ok");
      setAccountNo("");
      setServerName("");
      setNote("");
      setDepositAmount("");
      setTradingVolume("");
      load();
    } catch (e) {
      toast((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  async function copyRequestId(requestId: string) {
    try {
      await navigator.clipboard.writeText(requestId);
      toast("Request ID berhasil disalin.", "ok");
    } catch {
      toast("Tidak dapat menyalin otomatis. Silakan salin Request ID secara manual.", "err");
    }
  }

  const level: LevelKey = me?.level ?? "member";
  const info = levelInfo(level);
  const next = LEVELS.find((l) => LEVEL_RANK[l.key] > LEVEL_RANK[level]);

  return (
    <div className="gb-page">
      <div className="gb-pagehead">
        <span className="gb-eyebrow">Akun</span>
        <h1>Akun Member</h1>
        <p>Pantau level Anda, kirim verifikasi akun broker, dan lihat apa yang terbuka di setiap level.</p>
      </div>

      <section className="gb-panel stack gb-account-quicklinks" aria-label="Pintasan dan informasi akun">
        <div><span className="gb-eyebrow">PINTASAN</span><h2 style={{margin:"4px 0 6px"}}>Akses cepat</h2><p className="gb-muted">Pintasan tetap tersedia untuk pengunjung; aksi tertentu akan meminta login atau izin yang sesuai.</p></div>
        <div className="row">
          <Link href="/partner" className="btn btn-outline btn-sm">Partner</Link><Link href="/pdf-module" className="btn btn-outline btn-sm">E-Learning</Link>
          <Link href="/terminal" className="btn btn-outline btn-sm">Alat Trading</Link><Link href="/hiburan" className="btn btn-outline btn-sm">Rewards</Link><button type="button" className="btn btn-outline btn-sm" onClick={() => window.dispatchEvent(new Event("gb:install-pwa"))}>Install Aplikasi</button>
          <button type="button" className="btn btn-outline btn-sm" onClick={()=>window.dispatchEvent(new Event("gb:open-live-chat"))}>Live Chat</button>
        </div>
        <div className="gb-account-risk"><b>Peringatan risiko</b><p>{BRAND.disclaimer}</p></div>
      </section>
      {need && (
        <div className="gb-alert">
          <Icon name="lock" size={18} />
          <span>
            Fitur yang Anda buka membutuhkan level <b>{levelInfo(need).name}</b>. Lihat cara naik level di bawah.
          </span>
        </div>
      )}

      {loading ? (
        <div className="skeleton" style={{ height: 180 }} />
      ) : !user ? (
        <div className="gb-empty gb-empty-lg">
          <Icon name="user" size={28} />
          <h2>Masuk untuk melihat akun Anda</h2>
          <p>Masuk dengan Google untuk melihat level, mengirim verifikasi, dan membuka alat trading.</p>
          <button className="btn btn-primary btn-lg" onClick={login}>Masuk dengan Google</button>
        </div>
      ) : (
        <div className="gb-account-grid">
          <section className="gb-panel">
            <div className="gb-panel-head">
              <LevelBadge level={level} size={22} />
              <span className="gb-credit"><Icon name="wallet" size={16} /> {me?.credits ?? "-"} kredit</span>
            </div>
            <p className="gb-muted">
              {me?.levelExpiresAt && level !== "member"
                ? `Berlaku sampai ${formatDate(me.levelExpiresAt)}`
                : level === "member"
                  ? "Level awal"
                  : "Tanpa batas waktu"}
            </p>
            <ul className="gb-perks">
              {info.perks.map((p) => (
                <li key={p}><Icon name="check" size={16} strokeWidth={2.4} /> {p}</li>
              ))}
            </ul>
            {me && me.ib.pending > 0 && (
              <p className="gb-pending"><Icon name="clock" size={15} /> {me.ib.pending} pengajuan menunggu verifikasi</p>
            )}
          </section>

          <section className="gb-panel">
            <div className="gb-panel-head"><b>Naik level</b></div>
            {next ? (
              <>
                <LevelBadge level={next.key} size={20} />
                <p>{next.how}</p>
                <ul className="gb-perks">
                  {next.perks.map((p) => (
                    <li key={p}><Icon name="check" size={16} strokeWidth={2.4} /> {p}</li>
                  ))}
                </ul>
                {next.key === "verified" && (
                  <Link href="/partner" className="btn btn-primary">
                    Buka akun lewat partner <Icon name="arrow-right" size={16} />
                  </Link>
                )}
              </>
            ) : (
              <p>Anda sudah berada di level tertinggi.</p>
            )}
          </section>
        </div>
      )}

      {user && (
        <section className="gb-panel" id="verifikasi">
          <div className="gb-panel-head"><b>Verifikasi akun broker</b></div>
          {partners.length === 0 ? (
            <p className="gb-muted">Belum ada partner aktif. Verifikasi dibuka setelah partner tersedia.</p>
          ) : (
            <div className="gb-form">
              <label className="field">Partner
                <select value={partnerId} onChange={(e) => setPartnerId(e.target.value)}>
                  <option value="">Pilih partner</option>
                  {partners.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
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
              {partners.find((p) => p.id === partnerId)?.kind === "broker" && <div className="grid">
                <label className="field">Total deposit (USD)<input type="number" min="0" step="0.01" value={depositAmount} onChange={(e) => setDepositAmount(e.target.value)} placeholder="mis. 100" /></label>
                <label className="field">Total volume trading (lot)<input type="number" min="0" step="0.01" value={tradingVolume} onChange={(e) => setTradingVolume(e.target.value)} placeholder="mis. 5.5" /></label>
              </div>}
              <label className="field">Catatan / detail pembelian akun funded (opsional)
                <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} rows={2} placeholder="Untuk Prop Firm: tipe akun, paket yang dibeli, atau detail transaksi. Admin tetap memverifikasi ke portal partner." />
              </label>
              <div>
                <button className="btn btn-primary btn-lg" disabled={busy} onClick={submit}>
                  {busy ? "Mengirim..." : "Kirim untuk verifikasi"}
                </button>
              </div>
              <p className="gb-note">
                <Icon name="shield" size={16} /> Jangan pernah mengirim password trading atau investor password. Nomor akun saja sudah cukup.
              </p>
            </div>
          )}
        </section>
      )}

      <section className="gb-panel">
        <div className="gb-panel-head"><b>Ringkasan akun</b></div>
        <div className="grid">
          <div className="gb-stat"><span className="gb-muted">Verifikasi partner</span><b>{me?.ib.approved ? "Terverifikasi" : me?.ib.pending ? "Menunggu review" : "Belum diverifikasi"}</b><span className="gb-muted">{me?.ib.approved ?? 0} disetujui · {me?.ib.pending ?? 0} menunggu</span></div>
          <div className="gb-stat"><span className="gb-muted">PDF Starter</span><b>{pdfAccess.starter ? "Akses aktif" : "Belum terbuka"}</b><Link href="/pdf-module" className="small">Buka PDF Module →</Link></div>
          <div className="gb-stat"><span className="gb-muted">PDF Advance</span><b>{pdfAccess.advance ? "Akses aktif" : "Belum terbuka"}</b><Link href="/pdf-module" className="small">Lihat akses →</Link></div>
          <div className="gb-stat"><span className="gb-muted">Notifikasi</span><b>{unread} belum dibaca</b><Link href="/notifications" className="small">Buka inbox →</Link></div>
          <div className="gb-stat"><span className="gb-muted">Saldo reward</span><b>{me?.credits ?? 0} kredit</b><Link href="/rewards" className="small">Kelola bonus &amp; reward →</Link></div>
        </div>
      </section>

      <section className="gb-panel">
        <div className="gb-panel-head"><b>Riwayat pengajuan</b><span className="badge">{subs.length} pengajuan</span></div>
        {subs.length === 0 ? (
          <div className="gb-empty"><Icon name="clock" size={22} /><p>Belum ada riwayat pengajuan verifikasi partner.</p><Link href="#verifikasi" className="btn btn-outline btn-sm">Ajukan verifikasi</Link></div>
        ) : (
          <div className="gb-list">
            {subs.map((s) => {
              const st = STATUS[s.status] ?? { label: s.status, cls: "" };
              return (
                <div className="gb-list-row" key={s.id}>
                  <div>
                    <b>{s.partnerName} / {s.accountNo}</b>
                    <span className="gb-muted">{s.featureType ?? "partner_verification"} · Diajukan {formatDate(s.createdAt)}</span>
                    <div className="gb-request-id">
                      <span className="gb-muted">Request ID: <b>{s.requestId ?? s.id}</b></span>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => copyRequestId(s.requestId ?? s.id)}>
                        <Icon name="copy" size={14} /> Salin ID
                      </button>
                    </div>
                    {s.status === "pending" && <span className="gb-muted">Pengajuan sedang diperiksa admin. Anda tidak perlu mengirim ulang selama status masih menunggu.</span>}
                    {s.status === "approved" && <span className="gb-muted">Disetujui{s.reviewedAt ? ` pada ${formatDate(s.reviewedAt)}` : ""}. Status membership mengikuti ketentuan level yang berlaku.</span>}
                    {s.status === "rejected" && <span className="gb-muted">Ditinjau{s.reviewedAt ? ` pada ${formatDate(s.reviewedAt)}` : ""}. Alasan penolakan: {s.reason || "Belum ada keterangan dari admin."}</span>}
                    {s.status !== "pending" && s.status !== "rejected" && s.reason && <span className="gb-muted">Catatan admin: {s.reason}</span>}
                  </div>
                  <span className={`badge ${st.cls}`} style={{ marginBottom: 0 }}>{st.label}</span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="gb-panel">
        <div className="gb-panel-head"><b>Materi yang tersedia untuk akun Anda</b><Link href="/pdf-module" className="small">Buka PDF Module →</Link></div>
        {pdfItems.length === 0 ? <p className="gb-muted">Belum ada dokumen yang diterbitkan.</p> : <div className="gb-list">{pdfItems.slice(0, 5).map((item) => <div className="gb-list-row" key={item.id}><div><b>{item.title}</b><span className="gb-muted">{item.tier.toUpperCase()} · {item.pageCount} halaman</span></div><span className={"badge " + (item.accessible ? "badge-active" : "")}>{item.accessible ? "Dapat diakses" : "Terkunci"}</span></div>)}</div>}
      </section>
      <div className="gb-account-grid">
        <section className="gb-panel">
          <div className="gb-panel-head"><b>Notifikasi terbaru</b><span className="badge">{unread} belum dibaca</span></div>
          {recentNotifications.length === 0 ? <p className="gb-muted">Belum ada notifikasi.</p> : <div className="gb-list">{recentNotifications.map((n) => <div className="gb-list-row" key={n.id}><div><b>{n.title}</b><span className="gb-muted">{n.body}</span><span className="gb-muted">{formatDate(n.createdAt)}</span></div><span className={"badge " + (!n.read ? "badge-scheduled" : "")}>{n.read ? "Dibaca" : "Baru"}</span></div>)}</div>}
          <Link href="/notifications" className="btn btn-outline btn-sm">Buka semua notifikasi</Link>
        </section>
        <section className="gb-panel">
          <div className="gb-panel-head"><b>Aktivitas gacha terbaru</b><Link href="/rewards" className="small">Buka reward →</Link></div>
          {rewardActivity.length === 0 ? <p className="gb-muted">Belum ada aktivitas gacha.</p> : <div className="gb-list">{rewardActivity.map((r) => <div className="gb-list-row" key={r.id}><div><b>{r.reward?.title ?? "Hadiah"}</b><span className="gb-muted">{r.packageName} · {r.reward?.rarity ?? "Reward"}</span><span className="gb-muted">{formatDate(r.createdAt)}</span></div></div>)}</div>}
        </section>
      </div>
      <section className="gb-panel">
        <div className="gb-panel-head"><b>Riwayat penukaran hadiah</b><Link href="/rewards" className="small">Lihat reward →</Link></div>
        {redemptions.length === 0 ? <p className="gb-muted">Belum ada hadiah yang berhasil ditukar.</p> : <div className="gb-list">{redemptions.map((r) => <div className="gb-list-row" key={r.id}><div><b>{r.title}</b><span className="gb-muted">Berhasil ditukar · {formatDate(r.claimed!.claimedAt)}</span><span className="gb-muted">{r.claimed!.instructions}</span></div><span className="badge badge-active">Diklaim</span></div>)}</div>}
      </section>
      <section className="gb-panel">
        <div className="gb-panel-head"><div><b>Ticket Support</b><p className="gb-muted">Pusat bantuan untuk semua kendala akun dan penggunaan website.</p></div><span className="badge">{supportTickets.filter((t) => t.status !== "resolved").length} aktif · {supportTickets.filter((t) => t.userUnread).length} balasan baru</span></div>
        {supportTickets.length > 0 && <div className="gb-list">{supportTickets.slice(0, 3).map((t) => <div className="gb-list-row" key={t.id}><div><b>{t.subject}</b><span className="gb-muted">Diperbarui {formatDate(t.updatedAt)}</span></div><span className="badge">{t.status === "resolved" ? "Selesai" : t.status === "waiting_user" ? "Menunggu Anda" : "Diproses"}</span></div>)}</div>}
        <Link href="/support" className="btn btn-primary"><Icon name="info" size={16} /> Buka Ticket Support</Link>
      </section>
      <div className="gb-cta-row">
        <Link href="/terminal" className="btn btn-outline">Alat Trading</Link>
        <Link href="/rewards" className="btn btn-ghost">Bonus dan check-in</Link>
      </div>
    </div>
  );
}
