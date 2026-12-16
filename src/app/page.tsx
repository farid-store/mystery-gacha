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
    text: "Verified membuka Dashboard Akun dan sinyal EA. VIP membuka Quantum DOM dan indikator TradingView eksklusif.",
  },
];

const CHECKIN_BONUS = ["1x", "1,5x", "2x"];

export default function HomePage() {
  const { user, loading } = useAuth();
  const [partners, setPartners] = useState<Partner[] | null>(null);
  const [level, setLevel] = useState<LevelKey>("member");
  const [isAdmin, setIsAdmin] = useState(false);
  const [viewAs, setViewAs] = useState<ViewAs>("");

  useEffect(() => {
    setViewAs(getViewAs());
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

  const tools = MODULES.filter((m) => m.ready);

  return (
    <div
      className="gb-page gb-home"
      style={{
        backgroundColor: "#101214",
        color: "#F2EFE8",
        fontFamily: "var(--font-sans, 'DM Sans', sans-serif)",
      }}
    >
      <section className="gb-hero">
        <div className="gb-hero-top">
          <div className="gb-hero-copy">
            <span className="gb-eyebrow gb-home-kicker">
              <Icon name="trending-up" size={15} /> Trading membership ecosystem
            </span>
            <h1
              className="gb-h1"
              style={{ fontFamily: "var(--font-serif, 'Playfair Display', serif)" }}
            >
              Bangun proses trading yang lebih{" "}
              <span>terukur.</span>
            </h1>
            <p className="gb-lead">
              Akses alat analisis, backtest, pemantauan akun, dan fitur eksklusif
              dalam satu ekosistem Golden Break. Mulai sebagai Member, lalu buka
              akses yang sesuai dengan kebutuhan Anda.
            </p>
            <div className="gb-cta-row">
              <Link href="/terminal" className="btn btn-primary btn-lg gb-home-primary">
                {!loading && user ? "Buka alat trading" : "Mulai Gratis"}
                <Icon name="arrow-right" size={18} />
              </Link>
              <Link href="/partner" className="btn btn-outline btn-lg gb-home-secondary">
                Lihat jalur Verified
              </Link>
            </div>
            <p className="gb-home-cta-note">
              Mulai tanpa biaya sebagai Member <span aria-hidden="true">·</span>{" "}
              Upgrade akses melalui jalur yang tersedia
            </p>
          </div>

          <ul className="gb-facts">
            <li>
              <b style={{ fontFamily: "var(--font-mono, 'JetBrains Mono', monospace)" }}>
                {tools.length}
              </b>
              <span>alat analisis</span>
            </li>
            <li>
              <b style={{ fontFamily: "var(--font-mono, 'JetBrains Mono', monospace)" }}>
                {LEVELS.length}
              </b>
              <span>level akses</span>
            </li>
            <li>
              <b style={{ fontFamily: "var(--font-mono, 'JetBrains Mono', monospace)" }}>
                Gratis
              </b>
              <span>untuk mulai</span>
            </li>
          </ul>
        </div>

        <div className="gb-home-market">
          <div className="gb-home-market-head">
            <div>
              <span className="gb-eyebrow">Market overview</span>
              <h2>Awali analisis dari kondisi pasar.</h2>
              <p>Pratinjau XAU/USD dan US100 langsung dari TradingView.</p>
            </div>
            <span className="gb-home-market-note">Pilih timeframe M15 · H1 · H4</span>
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
        </div>
      </section>

      <div className="gb-home-live">
        <LiveAdminPortfolio />
      </div>

      <div className="gb-home-signals">
        <RealtimeSignalsSection effectiveRank={effectiveRank} />
      </div>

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

      <section className="gb-section gb-home-section gb-home-tools">
        <div className="gb-section-head">
          <span className="gb-eyebrow">Your trading toolkit</span>
          <h2 style={{ fontFamily: "var(--font-serif, 'Playfair Display', serif)" }}>
            Alat yang mendukung setiap tahap analisis.
          </h2>
          <p>
            Jelajahi tools Golden Break. Setiap fitur menampilkan level akses
            yang dibutuhkan, sehingga Anda tahu apa yang bisa digunakan sekarang
            dan apa yang terbuka di level berikutnya.
          </p>
        </div>
        <div className="gb-grid-tools">
          {tools.map((m) => {
            const need = levelInfo(m.minLevel);
            const locked = LEVEL_RANK[m.minLevel] > effectiveRank;
            const targetHref = !locked
              ? getUnlockedToolHref(m.key)
              : !user
                ? "/terminal"
                : need.key === "verified"
                  ? "/partner"
                  : "/member";

            return (
              <Link
                key={m.key}
                href={targetHref}
                className={`gb-feature${locked ? " is-locked" : ""}`}
                style={{
                  backgroundColor: "#1C2024",
                  borderColor: "rgba(197, 164, 109, 0.16)",
                  ...(locked ? { opacity: 0.78 } : {}),
                }}
              >
                <span className="gb-feature-icon" style={{ color: "#C5A46D" }}>
                  <Icon name={locked ? "lock" : m.iconName} size={24} />
                </span>
                <h3>{m.title}</h3>
                <p style={{ color: "#A5A7A8" }}>{m.desc}</p>
                <span className="gb-feature-foot">
                  <span className="gb-feature-meta">
                    <LevelBadge level={need.key} size={14} />
                    <span className="gb-muted">
                      {!locked
                        ? need.key === "member"
                          ? "Gratis"
                          : "Terbuka"
                        : !user
                          ? "Masuk untuk akses"
                          : `Butuh level ${need.name}`}
                    </span>
                  </span>
                  <span className="gb-feature-arrow" aria-hidden="true">
                    <Icon name={locked ? "lock" : "arrow-right"} size={16} />
                  </span>
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="gb-section gb-home-section gb-home-partners">
        <div className="gb-section-head">
          <span className="gb-eyebrow">Partner network</span>
          <h2 style={{ fontFamily: "var(--font-serif, 'Playfair Display', serif)" }}>
            Jalur partner untuk membuka akses Verified.
          </h2>
          <p>
            Lihat broker dan prop firm yang tersedia. Anda tidak membayar lebih
            mahal melalui link partner kami; akun yang memenuhi ketentuan dapat
            diajukan untuk verifikasi.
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

      <section className="gb-section gb-home-section gb-home-steps">
        <div className="gb-section-head">
          <span className="gb-eyebrow">How to get started</span>
          <h2 style={{ fontFamily: "var(--font-serif, 'Playfair Display', serif)" }}>
            Mulai sederhana. Buka akses secara bertahap.
          </h2>
          <p>
            Alur keanggotaan tetap transparan dari pendaftaran hingga verifikasi
            dan akses tools berdasarkan level.
          </p>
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

      <section className="gb-section gb-home-section gb-home-membership" id="membership">
        <div className="gb-section-head">
          <span className="gb-eyebrow">Membership access</span>
          <h2 style={{ fontFamily: "var(--font-serif, 'Playfair Display', serif)" }}>
            Pilih level akses yang sesuai dengan perjalanan Anda.
          </h2>
          <p>
            Semua orang dapat memulai sebagai Member. Verified dan VIP membuka
            akses tambahan berdasarkan ketentuan keanggotaan yang berlaku.
          </p>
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

        <div className="gb-grid-3 gb-levelcards">
          {LEVELS.map((l, idx) => {
            const unlocked = tools.filter(
              (m) => LEVEL_RANK[l.key] >= LEVEL_RANK[m.minLevel]
            );
            return (
              <div
                className="gb-levelcard"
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
                <ul className="gb-levelcard-features">
                  {unlocked.map((m) => (
                    <li key={m.key}>
                      <span className="gb-yes">
                        <Icon name="check" size={15} strokeWidth={2.4} />
                      </span>
                      <span>{m.title}</span>
                    </li>
                  ))}
                  <li>
                    <span className="gb-yes">
                      <Icon name="gift" size={15} />
                    </span>
                    <span>
                      Bonus check-in harian {CHECKIN_BONUS[idx] ?? "1x"}
                    </span>
                  </li>
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      <section
        className="gb-rewards-strip gb-home-rewards"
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
