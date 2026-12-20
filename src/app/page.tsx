"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";
import { Icon, LevelBadge, type IconName } from "@/components/Icon";
import { PartnerCard } from "@/components/PartnerCard";
import { LiveAdminPortfolio } from "@/components/LiveAdminPortfolio";
import { RealtimeSignalsSection } from "@/components/RealtimeSignalsSection";
import { apiFetch } from "@/lib/api";
import { BRAND, LEVELS, LEVEL_RANK, levelInfo, type LevelKey } from "@/lib/brand";
import { getViewAs, type ViewAs } from "@/lib/viewas";
import type { Partner } from "@/lib/partner";
import { MODULES } from "@/terminal/meta";

const HERO_MARKETS = [
  { key: "xau", label: "XAU/USD", sub: "Gold Spot", tvSymbol: "OANDA:XAUUSD" },
  { key: "us100", label: "US100", sub: "Nasdaq 100", tvSymbol: "OANDA:NAS100USD" },
] as const;

const CHART_INTERVALS = [
  { key: "15", label: "M15" },
  { key: "60", label: "H1" },
  { key: "240", label: "H4" },
] as const;

type IntervalKey = (typeof CHART_INTERVALS)[number]["key"];

function buildTradingViewUrl(symbol: string, interval: IntervalKey) {
  const params = new URLSearchParams({
    symbol,
    interval,
    hidesidetoolbar: "1",
    hidetoptoolbar: "1",
    symboledit: "0",
    saveimage: "0",
    toolbarbg: "131722",
    theme: "dark",
    style: "1",
    timezone: "Asia/Jakarta",
    locale: "id",
    hideideas: "1",
  });
  return `https://s.tradingview.com/widgetembed/?${params.toString()}`;
}

function getUnlockedToolHref(moduleKey: string) {
  if (moduleKey === "golden-zone-vip") return "/vip-indicator";
  return "/terminal";
}

function MarketChartCard({
  label,
  sub,
  tvSymbol,
}: {
  label: string;
  sub: string;
  tvSymbol: string;
}) {
  const [interval, setInterval] = useState<IntervalKey>("15");
  const [loaded, setLoaded] = useState(false);

  const src = buildTradingViewUrl(tvSymbol, interval);

  function changeInterval(next: IntervalKey) {
    if (next === interval) return;
    setLoaded(false);
    setInterval(next);
  }

  return (
    <div className="gb-hero-card">
      <div className="gb-hero-card-head">
        <div className="gb-tv-title">
          <span className="gb-live" aria-hidden="true" />
          <b>{label}</b>
          <span className="gb-tv-sub">{sub}</span>
        </div>
        <div className="gb-tv-group" role="tablist" aria-label={`Timeframe ${label}`}>
          {CHART_INTERVALS.map((tf) => (
            <button
              key={tf.key}
              type="button"
              role="tab"
              aria-selected={interval === tf.key}
              onClick={() => changeInterval(tf.key)}
              className={`gb-tv-tf${interval === tf.key ? " is-active" : ""}`}
            >
              {tf.label}
            </button>
          ))}
        </div>
      </div>

      <div className="gb-tv-wrap">
        {!loaded && (
          <div className="gb-tv-loading" aria-hidden="true">
            <span className="spinner" />
            <span>Memuat grafik {label}...</span>
          </div>
        )}
        <iframe
          key={`${tvSymbol}-${interval}`}
          src={src}
          title={`Grafik realtime ${label} (${interval})`}
          className={`gb-tv-iframe${loaded ? " is-ready" : ""}`}
          loading="lazy"
          onLoad={() => setLoaded(true)}
        />
      </div>
    </div>
  );
}

const STEPS: { icon: IconName; title: string; text: string }[] = [
  {
    icon: "user",
    title: "Daftar gratis",
    text: "Masuk dengan akun Google. Level Member langsung membuka Terminal Chart dan Backtest Lab.",
  },
  {
    icon: "link",
    title: "Buka akun lewat partner",
    text: "Pilih broker atau prop firm rekomendasi dan daftar lewat link partner kami.",
  },
  {
    icon: "shield-check",
    title: "Kirim untuk verifikasi",
    text: "Kirim nomor akun Anda. Admin memeriksanya di portal IB, lalu levelmu naik menjadi Verified.",
  },
  {
    icon: "grid",
    title: "Akses alat lebih lengkap",
    text: "Verified membuka Dashboard Akun dan sinyal EA. VIP membuka Quantum DOM dan indikator TradingView eksklusif. PDF Learning Module memiliki aktivasi tersendiri.",
  },
];

const CHECKIN_BONUS = ["1x", "1,5x", "2x"];
type PartnerBannerSettings = {
  enabled: boolean;
  imageUrl: string;
  targetUrl: string;
  imageAlt: string;
};

function PartnerAdBanner() {
  const [settings, setSettings] = useState<PartnerBannerSettings | null>(null);
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    fetch("/api/public/partner-banner", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { settings?: PartnerBannerSettings } | null) => {
        setSettings(d?.settings ?? null);
      })
      .catch(() => setSettings(null));
  }, []);

  useEffect(() => { setImageFailed(false); }, [settings?.imageUrl]);

  if (!settings?.enabled || !settings.imageUrl || imageFailed) {
    return (
      <aside className="gb-partner-ad" aria-label="Banner partner">
        <div className="gb-partner-ad-head">
          <span className="gb-eyebrow">Partner spotlight</span>
          <span className="gb-partner-ad-label">ADVERTISEMENT</span>
        </div>
        <div className="gb-partner-ad-placeholder">
          <span className="gb-partner-ad-mark"><Icon name="layout" size={28} /></span>
          <b>Ruang banner partner</b>
          <span>Tempatkan materi promosi partner di sini.</span>
        </div>
        <div className="gb-partner-ad-foot"><span>Partner resmi</span><span>Golden Break Capital</span></div>
      </aside>
    );
  }

  return (
    <aside className="gb-partner-ad" aria-label="Banner partner">
      <div className="gb-partner-ad-head">
        <span className="gb-eyebrow">Partner spotlight</span>
        <span className="gb-partner-ad-label">ADVERTISEMENT</span>
      </div>
      <a
        className="gb-partner-ad-media"
        href={settings.targetUrl}
        target="_blank"
        rel="sponsored noopener noreferrer"
        aria-label={settings.imageAlt || "Kunjungi partner"}
      >
        <img src={settings.imageUrl} alt={settings.imageAlt || "Banner partner"} onError={() => setImageFailed(true)} />
      </a>
      <div className="gb-partner-ad-foot">
        <span>Partner resmi</span>
        <span>Kunjungi penawaran <Icon name="external" size={13} /></span>
      </div>
    </aside>
  );
}

export default function HomePage() {
  const { user, loading } = useAuth();
  const [partners, setPartners] = useState<Partner[] | null>(null);
  const [level, setLevel] = useState<LevelKey>("member");
  const [isAdmin, setIsAdmin] = useState(false);
  const [viewAs, setViewAs] = useState<ViewAs>("");
  const [mobileLevel, setMobileLevel] = useState<LevelKey>("member");
  const [toolSlide, setToolSlide] = useState(0);
  const [toolPaused, setToolPaused] = useState(false);
  const [toolEnabled, setToolEnabled] = useState<Record<string, boolean>>({});
  const [toolMinLevels, setToolMinLevels] = useState<Record<string, LevelKey>>({});

  useEffect(() => {
    setViewAs(getViewAs());
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/public/trading-tools", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { tools?: Array<{ key: string; minLevel: LevelKey }> } | null) => {
        if (!active || !data?.tools) return;
        const visible = new Set(data.tools.map((tool) => tool.key));
        setToolEnabled(Object.fromEntries(MODULES.map((mod) => [mod.key, visible.has(mod.key)])));
        setToolMinLevels(Object.fromEntries(data.tools.map((tool) => [tool.key, tool.minLevel])));
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    fetch("/api/member/partners")
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d: { items: Partner[] }) => setPartners(d.items))
      .catch(() => setPartners([]));
  }, []);

  useEffect(() => {
    if (!user) {
      setLevel("member");
      setIsAdmin(false);
      return;
    }
    apiFetch<{ level: LevelKey; isAdmin: boolean }>(user, "/api/member/me")
      .then((m) => {
        setLevel(m.level);
        setMobileLevel(m.level);
        setIsAdmin(m.isAdmin);
      })
      .catch(() => {});
  }, [user]);

  const effectiveRank = !user
    ? 0
    : isAdmin
      ? viewAs
        ? LEVEL_RANK[viewAs]
        : 99
      : LEVEL_RANK[level];

  const tools = MODULES.filter((m) => m.ready && toolEnabled[m.key] !== false).map((m) => ({ ...m, minLevel: toolMinLevels[m.key] ?? m.minLevel }));

  useEffect(() => {
    if (toolPaused || tools.length < 2) return;
    const timer = window.setInterval(() => setToolSlide((current) => (current + 1) % tools.length), 4500);
    return () => window.clearInterval(timer);
  }, [toolPaused, tools.length]);

  return (
    <div
      className="gb-page"
      style={{
        backgroundColor: "#101214",
        color: "#F2EFE8",
        fontFamily: "var(--font-sans, 'DM Sans', sans-serif)",
      }}
    >
      <section className="gb-hero">
        <div className="gb-hero-top">
          <div className="gb-hero-copy">
            <span className="gb-eyebrow" style={{ color: "#C5A46D" }}>
              <Icon name="trending-up" size={15} /> Komunitas trader emas
            </span>
            <h1
              className="gb-h1"
              style={{ fontFamily: "var(--font-serif, 'Playfair Display', serif)" }}
            >
              Trading lebih terukur dengan{" "}
              <span style={{ color: "#C5A46D" }}>alat profesional</span>
            </h1>
            <p className="gb-lead" style={{ color: "#A5A7A8" }}>
              {BRAND.tagline}
            </p>
            <div className="gb-cta-row">
              <Link
                href="/partner"
                className="btn btn-primary btn-lg"
                style={{ backgroundColor: "#C5A46D", color: "#101214" }}
              >
                Buka akun lewat partner <Icon name="arrow-right" size={18} />
              </Link>
              <Link href="/terminal" className="btn btn-outline btn-lg">
                {!loading && user ? "Buka alat trading" : "Lihat alat trading"}
              </Link>
            </div>
          </div>

          <PartnerAdBanner />
        </div>

        <div className="gb-charts-grid">
          {HERO_MARKETS.map((m) => (
            <MarketChartCard
              key={m.key}
              label={m.label}
              sub={m.sub}
              tvSymbol={m.tvSymbol}
            />
          ))}
        </div>
      </section>

      <LiveAdminPortfolio />

      <RealtimeSignalsSection effectiveRank={effectiveRank} />

      <Link
        href={BRAND.promo.href}
        className="gb-banner"
        style={{ backgroundColor: "#1C2024", borderColor: "rgba(197, 164, 109, 0.28)" }}
      >
        <span className="gb-banner-icon" style={{ color: "#C5A46D" }}>
          <Icon name="megaphone" size={22} />
        </span>
        <span className="gb-banner-text">
          <small style={{ color: "#C5A46D" }}>{BRAND.promo.eyebrow}</small>
          <b>{BRAND.promo.title}</b>
          <span style={{ color: "#A5A7A8" }}>{BRAND.promo.text}</span>
        </span>
        <span className="gb-banner-cta" style={{ color: "#C5A46D" }}>
          {BRAND.promo.cta} <Icon name="arrow-right" size={16} />
        </span>
      </Link>

      <section className="gb-section">
        <div className="gb-section-head">
          <span className="gb-eyebrow" style={{ color: "#C5A46D" }}>
            Alat Trading
          </span>
          <h2 style={{ fontFamily: "var(--font-serif, 'Playfair Display', serif)" }}>
            Semua yang Anda butuhkan untuk menganalisis pasar
          </h2>
          <p style={{ color: "#A5A7A8" }}>
            Alat trading mengikuti level akun. PDF Learning Module memiliki jalur akses tersendiri.
          </p>
        </div>
        <div className="gb-home-tool-carousel"
          onMouseEnter={() => setToolPaused(true)} onMouseLeave={() => setToolPaused(false)}
          onFocusCapture={() => setToolPaused(true)}
          onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setToolPaused(false); }}
          onTouchStart={(event) => { setToolPaused(true); (event.currentTarget as HTMLDivElement).dataset.touchX = String(event.touches[0]?.clientX ?? ""); }}
          onTouchEnd={(event) => {
            const startX = Number((event.currentTarget as HTMLDivElement).dataset.touchX);
            const endX = event.changedTouches[0]?.clientX;
            if (Number.isFinite(startX) && typeof endX === "number" && Math.abs(endX - startX) > 36) {
              setToolSlide((current) => (current + (endX < startX ? 1 : -1) + tools.length) % tools.length);
            }
            setToolPaused(false);
          }}>
          <div className="gb-home-tool-window">
            {tools.map((m, index) => {
              const rawOffset = index - toolSlide;
              const offset = rawOffset > tools.length / 2 ? rawOffset - tools.length : rawOffset < -tools.length / 2 ? rawOffset + tools.length : rawOffset;
              const need = levelInfo(m.minLevel);
              const locked = LEVEL_RANK[m.minLevel] > effectiveRank;
              const targetHref = !locked
                ? getUnlockedToolHref(m.key)
                : !user ? "/terminal" : need.key === "verified" ? "/partner" : "/member";
              return (
                <Link key={m.key} href={targetHref}
                  className={`gb-feature gb-home-tool-slide gb-home-tool-pos-${Math.max(-2, Math.min(2, offset))}${index === toolSlide ? " is-active" : ""}`}
                  aria-hidden={Math.abs(offset) > 2}
                  tabIndex={index === toolSlide ? 0 : -1}
                  onClick={(event) => { if (index !== toolSlide) { event.preventDefault(); setToolSlide(index); } }}
                  style={{ backgroundColor: "#1C2024", borderColor: "rgba(197, 164, 109, 0.16)", ...(locked ? { opacity: 0.78 } : {}) }}>
                  <span className="gb-feature-icon" style={{ color: "#C5A46D" }}>
                    <Icon name={locked ? "lock" : m.iconName} size={24} />
                  </span>
                  <div className="gb-home-tool-title"><h3>{m.title}</h3><span>{index + 1} / {tools.length}</span></div>
                  <p style={{ color: "#A5A7A8" }}>{m.desc}</p>
                  <span className="gb-feature-foot">
                    <span className="gb-feature-meta">
                      <LevelBadge level={need.key} size={14} />
                      <span className="gb-muted">{!locked ? (need.key === "member" ? "Gratis" : "Terbuka") : !user ? "Masuk untuk akses" : `Butuh level ${need.name}`}</span>
                    </span>
                    <span className="gb-feature-arrow" aria-hidden="true"><Icon name={locked ? "lock" : "arrow-right"} size={16} /></span>
                  </span>
                </Link>
              );
            })}
          </div>
          <div className="gb-home-tool-controls">
            <button type="button" aria-label="Alat sebelumnya" onClick={() => setToolSlide((toolSlide - 1 + tools.length) % tools.length)}>‹</button>
            <div className="gb-home-tool-dots">
              {tools.map((m, index) => <button key={m.key} type="button" aria-label={`Alat ${index + 1}: ${m.title}`} aria-current={toolSlide === index ? "true" : undefined} className={toolSlide === index ? "is-active" : ""} onClick={() => setToolSlide(index)} />)}
            </div>
            <button type="button" aria-label="Alat berikutnya" onClick={() => setToolSlide((toolSlide + 1) % tools.length)}>›</button>
          </div>
        </div>
          <Link
            href="/pdf-module"
            className="gb-feature gb-learning-feature"
            style={{
              backgroundColor: "#1C2024",
              borderColor: "rgba(197, 164, 109, 0.3)",
            }}
          >
            <span className="gb-feature-icon" style={{ color: "#C5A46D" }}>
              <Icon name="book" size={24} />
            </span>
            <span className="gb-learning-kicker">Materi edukasi</span>
            <h3>PDF Learning Module</h3>
            <p style={{ color: "#A5A7A8" }}>
              Materi pembelajaran trading terstruktur untuk membantu proses belajar dari dasar hingga lanjutan.
            </p>
            <span className="gb-feature-foot">
              <span className="gb-feature-meta">
                <span className="gb-muted">Starter &amp; Advance</span>
              </span>
              <span className="gb-feature-arrow" aria-hidden="true">
                <Icon name="arrow-right" size={16} />
              </span>
            </span>
          </Link>
      </section>

      <section className="gb-section">
        <div className="gb-section-head">
          <span className="gb-eyebrow" style={{ color: "#C5A46D" }}>
            Partner
          </span>
          <h2 style={{ fontFamily: "var(--font-serif, 'Playfair Display', serif)" }}>
            Broker dan prop firm rekomendasi
          </h2>
          <p style={{ color: "#A5A7A8" }}>
            Daftar lewat link partner kami. Anda tidak membayar lebih, dan akun
            yang terverifikasi menaikkan level Anda.
          </p>
        </div>
        {partners === null && (
          <div className="gb-grid-3" aria-busy="true" aria-label="Memuat partner">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton gb-partner-skeleton" />
            ))}
          </div>
        )}
        {partners && partners.length === 0 && (
          <div className="gb-empty">
            <Icon name="link" size={22} />
            <p>Partner rekomendasi akan segera ditampilkan di sini.</p>
          </div>
        )}
        {partners && partners.length > 0 && (
          <div className="gb-grid-3">
            {partners.slice(0, 6).map((p) => (
              <PartnerCard key={p.id} partner={p} user={user} />
            ))}
          </div>
        )}
        {partners && partners.length > 6 && (
          <div className="gb-center">
            <Link href="/partner" className="btn btn-outline">
              Lihat semua partner
            </Link>
          </div>
        )}
      </section>

      <section className="gb-section">
        <div className="gb-section-head">
          <span className="gb-eyebrow" style={{ color: "#C5A46D" }}>
            Cara bergabung
          </span>
          <h2 style={{ fontFamily: "var(--font-serif, 'Playfair Display', serif)" }}>
            Empat langkah menuju akses penuh
          </h2>
        </div>
        <ol className="gb-steps">
          {STEPS.map((s, i) => (
            <li
              key={s.title}
              style={{
                backgroundColor: "#1C2024",
                borderColor: "rgba(197, 164, 109, 0.16)",
              }}
            >
              <span
                className="gb-step-num"
                style={{
                  color: "#C5A46D",
                  fontFamily: "var(--font-mono, 'JetBrains Mono', monospace)",
                }}
              >
                0{i + 1}
              </span>
              <span className="gb-step-icon" style={{ color: "#C5A46D" }}>
                <Icon name={s.icon} size={22} />
              </span>
              <h3>{s.title}</h3>
              <p style={{ color: "#A5A7A8" }}>{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="gb-section">
        <div className="gb-section-head">
          <span className="gb-eyebrow" style={{ color: "#C5A46D" }}>
            Level member
          </span>
          <h2 style={{ fontFamily: "var(--font-serif, 'Playfair Display', serif)" }}>
            Apa yang terbuka di setiap level
          </h2>
        </div>
        <div className="gb-table-wrap gb-matrix-desktop">
          <table className="gb-matrix">
            <thead>
              <tr>
                <th>Fitur</th>
                {LEVELS.map((l) => (
                  <th key={l.key}>
                    <LevelBadge level={l.key} size={16} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tools.map((m) => (
                <tr key={m.key}>
                  <td>
                    <span className="gb-cell-name">
                      <Icon name={m.iconName} size={17} /> {m.title}
                    </span>
                  </td>
                  {LEVELS.map((l) => (
                    <td key={l.key}>
                      {LEVEL_RANK[l.key] >= LEVEL_RANK[m.minLevel] ? (
                        <span className="gb-yes">
                          <Icon name="check" size={18} strokeWidth={2.4} />
                        </span>
                      ) : (
                        <span className="gb-dash">-</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="gb-matrix-separate-row">
                <td>
                  <span className="gb-cell-name">
                    <Icon name="book" size={17} /> PDF Learning Module
                  </span>
                </td>
                {LEVELS.map((l) => (
                  <td key={l.key}>
                    <span className="gb-separate-access">Aktivasi terpisah</span>
                  </td>
                ))}
              </tr>
              <tr>
                <td>
                  <span className="gb-cell-name">
                    <Icon name="gift" size={17} /> Bonus check-in harian
                  </span>
                </td>
                {LEVELS.map((l, idx) => (
                  <td key={l.key} className="gb-matrix-bonus">
                    {CHECKIN_BONUS[idx] ?? "1x"}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>

        <div className="gb-level-mobile-switch" role="tablist" aria-label="Pilih level akun">
          {LEVELS.map((l) => (
            <button key={l.key} type="button" role="tab" aria-selected={mobileLevel === l.key}
              className={mobileLevel === l.key ? "is-active" : ""}
              onClick={() => setMobileLevel(l.key)}>
              <LevelBadge level={l.key} size={14} />
            </button>
          ))}
        </div>
        <div className="gb-grid-3 gb-levelcards">
          {LEVELS.map((l, idx) => {
            const unlocked = tools.filter(
              (m) => LEVEL_RANK[l.key] >= LEVEL_RANK[m.minLevel]
            );
            return (
              <div
                className={`gb-levelcard${mobileLevel === l.key ? " is-mobile-active" : ""}`}
                key={l.key}
                style={{
                  backgroundColor: "#1C2024",
                  borderColor: l.color + "55",
                }}
              >
                <div className="gb-levelcard-head">
                  <LevelBadge level={l.key} size={18} />
                  <span className="gb-levelcard-count">
                    {unlocked.length} alat
                  </span>
                </div>
                <p style={{ color: "#A5A7A8" }}>{l.how}</p>
                <details className="gb-levelcard-details">
                  <summary>
                    <span>Lihat semua alat</span>
                    <span className="gb-levelcard-details-count">{unlocked.length} alat <Icon name="chevron-down" size={15} /></span>
                  </summary>
                  <ul className="gb-levelcard-features">
                    {unlocked.map((m) => (
                      <li key={m.key}>
                        <span className="gb-yes">
                          <Icon name="check" size={15} strokeWidth={2.4} />
                        </span>
                        <span>{m.title}</span>
                      </li>
                    ))}
                    <li className="gb-levelcard-separate">
                      <span className="gb-separate-icon">
                        <Icon name="book" size={15} />
                      </span>
                      <span>
                        <b>PDF Learning Module</b>
                        <small>Aktivasi terpisah</small>
                      </span>
                    </li>
                    <li>
                      <span className="gb-yes">
                        <Icon name="gift" size={15} />
                      </span>
                      <span>
                        Bonus check-in harian {CHECKIN_BONUS[idx] ?? "1x"}
                      </span>
                    </li>
                  </ul>
                </details>
              </div>
            );
          })}
        </div>

        <div className="gb-learning-benefit">
          <div className="gb-learning-benefit-copy">
            <span className="gb-eyebrow" style={{ color: "#C5A46D" }}>
              Learning Library
            </span>
            <h3>Belajar trading dengan materi yang lebih terarah</h3>
            <p>
              Akses materi PDF tersedia dalam dua kategori. Setiap kategori memiliki ketentuan akses dan proses aktivasi masing-masing.
            </p>
          </div>
          <div className="gb-learning-tiers">
            <div className="gb-learning-tier">
              <span className="gb-learning-tier-icon"><Icon name="book" size={19} /></span>
              <div>
                <b>Starter</b>
                <p>Materi fondasi dan pembelajaran dasar.</p>
              </div>
            </div>
            <div className="gb-learning-tier">
              <span className="gb-learning-tier-icon"><Icon name="layers" size={19} /></span>
              <div>
                <b>Advance</b>
                <p>Materi lanjutan untuk pendalaman metode trading.</p>
              </div>
            </div>
          </div>
          <Link href="/pdf-module" className="btn btn-outline gb-learning-cta">
            Buka Learning Library <Icon name="arrow-right" size={16} />
          </Link>
        </div>
      </section>

      <section
        className="gb-rewards-strip"
        style={{
          backgroundColor: "#1C2024",
          borderColor: "rgba(197, 164, 109, 0.24)",
        }}
      >
        <span className="gb-rewards-icon" style={{ color: "#C5A46D" }}>
          <Icon name="gift" size={24} />
        </span>
        <div>
          <h3>Rewards untuk member</h3>
          <p style={{ color: "#A5A7A8" }}>
            Check-in harian, misi, dan gacha kartu adalah bonus sampingan
            sebagai hiburan. Tidak mengganggu aktivitas trading Anda.
          </p>
        </div>
        <Link href="/hiburan" className="btn btn-outline">
          Lihat rewards
        </Link>
      </section>
    </div>
  );
}
