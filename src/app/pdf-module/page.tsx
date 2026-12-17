"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { useAuth } from "@/lib/auth/AuthProvider";
import { apiFetch } from "@/lib/api";

type PdfItem = { id: string; title: string; description?: string; tier: "starter" | "advance"; pageCount: number; size: number; createdAt: string; accessible: boolean };
type Checkout = { configured: boolean; eligible?: boolean; alreadyOwned?: boolean; checkoutId?: string; expiresAtMs?: number; amount?: number; qris?: string; pending?: { id: string; amount: number; createdAt: string } | null; error?: string };

export default function PdfModulePage() {
  const { user, loading, login } = useAuth();
  const [items, setItems] = useState<PdfItem[]>([]);
  const [access, setAccess] = useState({ starter: false, advance: false });
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [qrImage, setQrImage] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [readerUrl, setReaderUrl] = useState<string | null>(null);
  const [readerTitle, setReaderTitle] = useState("");
  const [advanceModalOpen, setAdvanceModalOpen] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const data = await apiFetch<{ items: PdfItem[]; access: { starter: boolean; advance: boolean } }>(user, "/api/member/pdf");
      setItems(data.items); setAccess(data.access);
    } catch (e) { setMessage((e as Error).message); }
  }, [user]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => () => { if (readerUrl) URL.revokeObjectURL(readerUrl); }, [readerUrl]);

  async function openAdvanceModal() {
    if (!user) return;
    setAdvanceModalOpen(true); setMessage(""); setCheckout(null); setQrImage("");
    try {
      const c = await apiFetch<Checkout>(user, "/api/member/pdf/advance");
      setCheckout(c);
      if (c.qris) setQrImage(await QRCode.toDataURL(c.qris, { width: 260, margin: 2, errorCorrectionLevel: "M" }));
    } catch (e) { setMessage((e as Error).message); }
  }

  async function openPdf(item: PdfItem) {
    if (!user) return;
    setBusy(item.id); setMessage("");
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/member/pdf/" + encodeURIComponent(item.id), { headers: { Authorization: "Bearer " + token }, cache: "no-store" });
      if (!res.ok) throw new Error(await res.text());
      const blob = await res.blob();
      if (readerUrl) URL.revokeObjectURL(readerUrl);
      setReaderUrl(URL.createObjectURL(blob)); setReaderTitle(item.title);
    } catch (e) { setMessage((e as Error).message); }
    finally { setBusy(null); }
  }

  async function downloadPdf(item: PdfItem) {
    if (!user || item.tier !== "advance") return;
    setBusy(item.id); setMessage("");
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/member/pdf/" + encodeURIComponent(item.id) + "?download=1", { headers: { Authorization: "Bearer " + token }, cache: "no-store" });
      if (!res.ok) throw new Error(await res.text());
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a"); a.href = url; a.download = "golden-break-" + item.id + ".pdf"; a.click();
      URL.revokeObjectURL(url);
    } catch (e) { setMessage((e as Error).message); }
    finally { setBusy(null); }
  }
  async function submitProof() {
    if (!user || !proof) return setMessage("Pilih bukti pembayaran terlebih dahulu.");
    setBusy("proof"); setMessage("");
    try {
      const token = await user.getIdToken();
      const body = new FormData(); body.set("proof", proof); body.set("checkoutId", checkout?.checkoutId ?? "");
      const res = await fetch("/api/member/pdf/advance", { method: "POST", headers: { Authorization: "Bearer " + token }, body });
      if (!res.ok) throw new Error(await res.text());
      const submitted = await res.json() as { id?: string };
      setCheckout(current => current ? { ...current, pending: { id: submitted.id ?? "terkirim", amount: current.amount ?? 0, createdAt: new Date().toISOString() } } : current);
      setProof(null); setMessage("Bukti berhasil dikirim. Admin akan memeriksanya melalui menu Review Bukti.");
      const picker = document.getElementById("pdf-payment-proof") as HTMLInputElement | null;
      if (picker) picker.value = "";
      await load();
    } catch (e) { setMessage((e as Error).message); }
    finally { setBusy(null); }
  }

  if (loading) return <div className="skeleton" style={{ height: 260 }} />;
  return <main className="gb-page pdf-module-page">
    <div className="gb-pagehead"><span className="gb-eyebrow">Golden Break Capital</span><h1>PDF Learning Module</h1><p>Materi eksklusif trading dengan akses berdasarkan status keanggotaan.</p></div>
    {!user ? <div className="gb-empty gb-empty-lg"><h2>Masuk untuk membuka PDF</h2><p>Silakan masuk menggunakan akun Golden Break Capital.</p><button className="btn btn-primary" onClick={login}>Masuk dengan Google</button></div> : <>
      <section className="gb-panel stack" style={{ gap: 14 }}>
        <div className="row space" style={{ alignItems: "flex-start" }}><div><span className="gb-eyebrow">LIBRARY ACCESS</span><h2 style={{ margin: "6px 0" }}>Koleksi materi trading</h2><p className="small">Jelajahi seluruh materi yang diterbitkan. Materi terkunci tetap terlihat dan dapat dibuka setelah syarat akses terpenuhi.</p></div><span className="badge">{items.length} materi</span></div>
        <div className="grid pdf-tier-grid">
          <div className="gb-panel pdf-tier-card" style={{ background: "var(--panel-2)" }}><div className="row space"><b>Starter</b><span className="badge">{access.starter ? "AKTIF" : "TERKUNCI"}</span></div><p className="small">VIP aktif + klik link partner + verifikasi partner disetujui admin.</p><Link href="/member#verifikasi" className="btn btn-outline btn-sm">Ajukan verifikasi partner →</Link></div>
          <div className="gb-panel stack pdf-tier-card" style={{ background: "var(--panel-2)", gap: 10 }}><div className="row space"><b>Advance</b><span className="badge">{access.advance ? "AKTIF" : "TERKUNCI"}</span></div><p className="small">VIP aktif + pembelian satu kali + bukti pembayaran disetujui admin.</p>{!access.advance && <button className="btn btn-sm" style={{ background: "linear-gradient(180deg, #ffd54a, #f5b301)", borderColor: "#f5b301", color: "#17130a", fontWeight: 800 }} onClick={openAdvanceModal}>Aktifkan PDF Advance →</button>}</div>
        </div>
      </section>
      {advanceModalOpen && <div role="dialog" aria-modal="true" aria-label="Aktivasi PDF Advance" onClick={(e) => { if (e.target === e.currentTarget) setAdvanceModalOpen(false); }} style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0,0,0,.72)", display: "grid", placeItems: "center", padding: 16 }}>
        <section className="gb-panel stack" style={{ width: "min(100%, 520px)", maxHeight: "90vh", overflowY: "auto", boxShadow: "0 24px 80px rgba(0,0,0,.4)" }}>
          <div className="row space"><div><span className="gb-eyebrow">PDF MODULE</span><h2 style={{ margin: "4px 0" }}>Aktivasi PDF Advance</h2></div><button className="btn btn-outline btn-sm" onClick={() => setAdvanceModalOpen(false)}>Tutup</button></div>
          {!checkout && <p className="small">Menyiapkan pembayaran...</p>}
          {checkout?.eligible === false && <p className="gb-alert">PDF Advance hanya dapat diajukan oleh member VIP aktif.</p>}
          {checkout?.pending && <div><b>Bukti pembayaran sedang diperiksa</b><p className="small">Request ID: {checkout.pending.id}</p><p>Mohon tunggu keputusan admin. Anda tidak perlu mengirim bukti ulang.</p></div>}
          {checkout?.alreadyOwned && <p>Akses PDF Advance sudah aktif di akun Anda.</p>}
          {checkout?.eligible !== false && checkout?.configured && !checkout.pending && !checkout.alreadyOwned && <>
            <p>Harga aktivasi: <b>Rp {Number(checkout.amount ?? 100000).toLocaleString("id-ID")}</b></p>
            {qrImage && <img src={qrImage} alt="QRIS pembayaran PDF Advance" width={260} height={260} style={{ background: "#fff", padding: 8, borderRadius: 12, alignSelf: "center" }} />}
            <p className="small">Scan QRIS, lalu unggah bukti pembayaran untuk diperiksa admin.</p>
            <label className="field">Bukti pembayaran (JPG, PNG, WEBP, PDF; maksimal 5 MB)<input id="pdf-payment-proof" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e => setProof(e.target.files?.[0] ?? null)} /></label>
            <button className="btn btn-primary" disabled={!proof || busy === "proof"} onClick={submitProof}>{busy === "proof" ? "Mengirim..." : "Kirim bukti pembayaran"}</button>
          </>}
          {checkout && !checkout.configured && checkout.eligible !== false && <p className="gb-alert">{checkout.error ?? "Pembayaran belum tersedia. Silakan hubungi admin."}</p>}
          {message && <p className="gb-alert">{message}</p>}
        </section>
      </div>}
      {message && <p className="gb-alert">{message}</p>}
      {items.length === 0 ? <div className="gb-empty"><h2>Belum ada materi diterbitkan</h2><p>Materi akan muncul di sini setelah admin mengunggahnya.</p></div> :
        <section className="stack">
          <div className="row space"><div><span className="gb-eyebrow">LEARNING LIBRARY</span><h2 style={{ margin: "4px 0" }}>Semua materi</h2></div><span className="small">{items.filter(x => x.accessible).length} dari {items.length} dapat diakses</span></div>
          <div className="grid pdf-material-grid">
            {items.map(item => <article className="gb-panel stack pdf-material-card" key={item.id} style={{ position: "relative", minWidth: 0, opacity: item.accessible ? 1 : 0.88 }}>
              <div className="row space"><span className="gb-eyebrow">{item.tier.toUpperCase()} MODULE</span><span className={`badge ${item.accessible ? "pdf-status-open" : "pdf-status-locked"}`}>{item.accessible ? "TERBUKA" : "TERKUNCI"}</span></div>
              <div style={{ minHeight: 72 }}><h3 style={{ margin: "4px 0 8px" }}>{item.title}</h3><p className="small">{item.description || "Materi pembelajaran Golden Break Capital."}</p></div>
              <div className="row space"><span className="small">{item.pageCount} halaman · {Math.ceil(item.size / 1024)} KB</span><span className="small">{item.tier === "starter" ? "Akses Starter" : "Akses Advance"}</span></div>
              {item.accessible ? <div className="row wrap"><button className="btn btn-primary" disabled={busy === item.id} onClick={() => openPdf(item)}>{busy === item.id ? "Memproses..." : "Baca materi"}</button>{item.tier === "advance" && <button className="btn btn-outline" disabled={busy === item.id} onClick={() => downloadPdf(item)}>Unduh ber-watermark</button>}</div> :
                <div className="stack" style={{ gap: 8 }}><p className="small">Materi ini tersedia, tetapi akun Anda belum memenuhi syarat akses.</p>{item.tier === "starter" ? <Link href="/member#verifikasi" className="btn btn-outline">Ajukan verifikasi partner</Link> : <span className="small">Penuhi syarat VIP dan selesaikan pembelian Advance untuk membuka materi ini.</span>}</div>}
            </article>)}
          </div>
        </section>}
      {readerUrl && <section className="gb-panel stack">
        <div className="row space"><h2>{readerTitle}</h2><button className="btn btn-outline" onClick={() => { URL.revokeObjectURL(readerUrl); setReaderUrl(null); }}>Tutup</button></div>
        <iframe title={readerTitle} src={readerUrl} style={{ width: "100%", height: "75vh", border: "1px solid var(--line)", borderRadius: 12, background: "#fff" }} />
        <p className="small">Dokumen diberi watermark identitas akun. Screenshot dan pemotretan layar tetap mungkin dilakukan.</p>
      </section>}
    </>}
    <div className="gb-cta-row"><Link href="/member" className="btn btn-outline">Akun Member</Link></div>
  </main>;
}
