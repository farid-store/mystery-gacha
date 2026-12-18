"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useToast } from "@/components/Toast";
import { Icon, LevelBadge } from "@/components/Icon";
import { apiFetch } from "@/lib/api";
import { LEVEL_RANK, levelInfo, type LevelKey } from "@/lib/brand";
import { getViewAs, type ViewAs } from "@/lib/viewas";
import { MODULES, getModuleHref, type TerminalModule } from "@/terminal/meta";

export default function TerminalHubPage() {
  const { user, loading, login } = useAuth();
  const toast = useToast();
  const [level, setLevel] = useState<LevelKey>("member");
  const [isAdmin, setIsAdmin] = useState(false);
  const [viewAs, setViewAs] = useState<ViewAs>("");
  const [busy, setBusy] = useState<string | null>(null);
  const [minLevels, setMinLevels] = useState<Record<string, LevelKey>>({});
  const [activeSlide, setActiveSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const [touchStart, setTouchStart] = useState<number | null>(null);

  useEffect(() => {
    setViewAs(getViewAs());
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    apiFetch<{ level: LevelKey; isAdmin: boolean; minLevels: Record<string, LevelKey> }>(user, "/api/member/tool-access")
      .then((m) => {
        if (!active) return;
        setLevel(m.level);
        setIsAdmin(m.isAdmin);
        setMinLevels(m.minLevels);
      })
      .catch(async (accessError) => {
        // Fallback: jika endpoint konfigurasi alat gagal, tetap baca level akun
        // dari endpoint profil agar VIP tidak diam-diam dianggap Member.
        try {
          const profile = await apiFetch<{ level: LevelKey; isAdmin?: boolean }>(user, "/api/member/me");
          if (!active) return;
          setLevel(profile.level);
          setIsAdmin(Boolean(profile.isAdmin));
          setMinLevels(Object.fromEntries(MODULES.map((m) => [m.key, m.minLevel])));
          toast("Konfigurasi akses alat gagal dimuat. Level akun berhasil dipulihkan; aturan akses tetap diverifikasi server.", "err");
        } catch (profileError) {
          if (!active) return;
          toast("Gagal memuat status akses alat. Muat ulang halaman atau masuk kembali. " + (profileError instanceof Error ? profileError.message : String(accessError)), "err");
        }
      });
    return () => { active = false; };
  }, [user, toast]);

  const modules = MODULES.filter((m) => m.ready);
  useEffect(() => {
    if (paused || modules.length < 2) return;
    const timer = window.setInterval(() => setActiveSlide((current) => (current + 1) % modules.length), 4500);
    return () => window.clearInterval(timer);
  }, [paused, modules.length]);

  // Pangkat efektif: admin membuka semua, kecuali sedang memakai mode "Lihat sebagai".
  const rank = isAdmin ? (viewAs ? LEVEL_RANK[viewAs] : 99) : LEVEL_RANK[level];

  async function open(mod: TerminalModule) {
    if (!user) return;
    setBusy(mod.key);
    try {
      // pastikan cookie sesi server terpasang sebelum membuka modul
      const token = await user.getIdToken();
      const r = await fetch("/api/session", { method: "POST", headers: { Authorization: `Bearer ${token}` } });
      if (!r.ok) throw new Error("Gagal menyiapkan sesi. Coba lagi.");
      window.location.href = getModuleHref(mod);
    } catch (e) {
      toast((e as Error).message, "err");
      setBusy(null);
    }
  }

  return (
    <div className="gb-page gb-terminal-page">
      <div className="gb-pagehead">
        <span className="gb-eyebrow">Alat Trading</span>
        <h1>Alat trading Golden Break</h1>
        <p>Pilih alat yang ingin Anda buka. Setiap alat memiliki ruang kerja tersendiri dengan akses sesuai level akun.</p>
      </div>

      {isAdmin && (
        <div className="gb-alert">
          <Icon name="info" size={18} />
          <span>
            {viewAs
              ? <>Mode pratinjau: Anda melihat sebagai <b>{levelInfo(viewAs).name}</b>. Ubah lewat menu akun, bagian Lihat sebagai.</>
              : <>Anda masuk sebagai <b>Admin</b>, jadi semua alat terbuka. Untuk menguji penguncian, pilih Lihat sebagai di menu akun.</>}
          </span>
        </div>
      )}

      {!loading && !user && (
        <div className="gb-empty gb-empty-lg">
          <Icon name="lock" size={28} />
          <h2>Masuk untuk membuka alat</h2>
          <p>Level Member gratis dan langsung membuka Terminal Chart dan Backtest Lab.</p>
          <button className="btn btn-primary btn-lg" onClick={login}>Masuk dengan Google</button>
        </div>
      )}

      <section className="gb-tool-carousel" aria-label="Daftar seluruh alat trading"
        onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
        onFocusCapture={() => setPaused(true)}
        onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPaused(false); }}
        onTouchStart={(event) => { setPaused(true); setTouchStart(event.changedTouches[0]?.clientX ?? null); }}
        onTouchEnd={(event) => {
          const end = event.changedTouches[0]?.clientX;
          if (touchStart !== null && typeof end === "number" && Math.abs(end - touchStart) > 36) {
            setActiveSlide((current) => (current + (end < touchStart ? 1 : -1) + modules.length) % modules.length);
          }
          setTouchStart(null);
          setPaused(false);
        }}>
        <div className="gb-tool-carousel-top">
          <div><span className="gb-eyebrow">15 ruang kerja</span><p>Geser untuk menjelajahi semua alat trading.</p></div>
          <span className="gb-tool-counter">{activeSlide + 1} / {modules.length}</span>
        </div>
        <div className="gb-tool-slide-window">
          {modules.map((m, index) => {
            const minLevel = minLevels[m.key] ?? m.minLevel;
            const locked = LEVEL_RANK[minLevel] > rank;
            const need = levelInfo(minLevel);
            return (
              <article className={`gb-tool gb-tool-slide${index === activeSlide ? " is-active" : ""}`} key={m.key} aria-hidden={index !== activeSlide}>
                <div className="gb-tool-head">
                  <span className="gb-feature-icon"><Icon name={locked ? "lock" : m.iconName} size={26} /></span>
                  <LevelBadge level={need.key} size={15} />
                </div>
                <h3>{m.title}</h3><p>{m.desc}</p>
                {!user ? (
                  <button className="btn btn-outline" onClick={login}>Masuk untuk membuka</button>
                ) : locked ? (
                  <Link href={need.key === "verified" ? "/partner" : "/member"} className="btn btn-outline"><Icon name="lock" size={16} /> Butuh level {need.name}</Link>
                ) : (
                  <button className="btn btn-primary" disabled={busy === m.key} onClick={() => open(m)}>
                    {busy === m.key ? "Membuka..." : "Buka alat"} <Icon name="arrow-right" size={16} />
                  </button>
                )}
              </article>
            );
          })}
        </div>
        <div className="gb-tool-carousel-controls">
          <button type="button" aria-label="Alat sebelumnya" onClick={() => setActiveSlide((activeSlide - 1 + modules.length) % modules.length)}><Icon name="chevron-left" size={18} /></button>
          <div className="gb-tool-dots" aria-label="Pilih slide alat">
            {modules.map((m, index) => <button key={m.key} type="button" aria-label={`Slide ${index + 1}: ${m.title}`} aria-current={activeSlide === index ? "true" : undefined} className={activeSlide === index ? "is-active" : ""} onClick={() => setActiveSlide(index)} />)}
          </div>
          <button type="button" aria-label="Alat berikutnya" onClick={() => setActiveSlide((activeSlide + 1) % modules.length)}><Icon name="chevron-right" size={18} /></button>
        </div>
      </section>
      <div className="gb-tool-learning-link">
        <Link href="/pdf-module" className="btn btn-outline"><Icon name="book" size={16} /> PDF Learning Module <Icon name="arrow-right" size={16} /></Link>
      </div>
      <style jsx global>{`
        .gb-terminal-page .gb-grid-2 {
          display: grid !important;
          grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
          gap: 14px !important;
          align-items: stretch;
        }
        .gb-terminal-page .gb-tool {
          min-width: 0;
          padding: 16px;
          gap: 10px;
          border-radius: 14px;
        }
        .gb-terminal-page .gb-tool-head { align-items: center; }
        .gb-terminal-page .gb-feature-icon { width: 38px; height: 38px; }
        .gb-terminal-page .gb-tool h3 {
          font-size: 14px;
          line-height: 1.35;
          overflow-wrap: anywhere;
        }
        .gb-terminal-page .gb-tool p {
          font-size: 12px;
          line-height: 1.45;
          display: -webkit-box;
          -webkit-box-orient: vertical;
          -webkit-line-clamp: 2;
          overflow: hidden;
          min-height: 35px;
        }
        .gb-terminal-page .gb-tool .btn {
          min-height: 36px;
          padding: 8px 11px;
          font-size: 12px;
          white-space: nowrap;
        }
        @media (max-width: 1050px) {
          .gb-terminal-page .gb-grid-2 { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }
        }
        @media (max-width: 680px) {
          .gb-terminal-page .gb-grid-2 { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; gap: 10px !important; }
          .gb-terminal-page .gb-tool { padding: 12px; gap: 8px; }
          .gb-terminal-page .gb-feature-icon { width: 32px; height: 32px; }
          .gb-terminal-page .gb-tool h3 { font-size: 12px; }
          .gb-terminal-page .gb-tool p { font-size: 10px; line-height: 1.4; min-height: 28px; }
          .gb-terminal-page .gb-tool .btn { width: 100%; padding: 7px 6px; font-size: 10px; }
        }
      `}</style>
    </div>
  );
}
