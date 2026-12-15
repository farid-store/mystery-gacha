"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";
import { Icon, LevelBadge, type IconName } from "@/components/Icon";
import { PartnerCard } from "@/components/PartnerCard";
import { BRAND, LEVELS, LEVEL_RANK } from "@/lib/brand";
import type { Partner } from "@/lib/partner";
import { MODULES } from "@/terminal/meta";

const CHART_SYMBOLS = [
  { key: "xau", label: "XAU/USD", tvSymbol: "OANDA:XAUUSD" },
  { key: "us100", label: "US100", tvSymbol: "OANDA:NAS100USD" },
] as const;

const CHART_INTERVALS = [
  { key: "15", label: "M15" },
  { key: "60", label: "H1" },
  { key: "240", label: "H4" },
] as const;

type SymbolKey = (typeof CHART_SYMBOLS)[number]["key"];
type IntervalKey = (typeof CHART_INTERVALS)[number]["key"];

function TradingViewHeroChart({
  tvSymbol,
  interval,
}: {
  tvSymbol: string;
  interval: IntervalKey;
}) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    container.innerHTML = "";

    const widgetHost = document.createElement("div");
    widgetHost.className = "tradingview-widget-container__widget";
    widgetHost.style.width = "100%";
    widgetHost.style.height = "100%";

    const script = document.createElement("script");
    script.src =
      "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
    script.type = "text/javascript";
    script.async = true;
    script.innerHTML = JSON.stringify({
      autosize: true,
      symbol: tvSymbol,
      interval,
      timezone: "Asia/Jakarta",
      theme: "dark",
      style: "1",
      locale: "id",
      backgroundColor: "#0f1420",
      gridColor: "rgba(255, 255, 255, 0.05)",
      hide_top_toolbar: true,
      hide_side_toolbar: true,
      hide_legend: false,
      hide_volume: true,
      allow_symbol_change: false,
      save_image: false,
      calendar: false,
      support_host: "https://www.tradingview.com",
    });

    container.appendChild(widgetHost);
    container.appendChild(script);

    return () => {
      container.innerHTML = "";
    };
  }, [tvSymbol, interval]);

  return (
    <div
      ref={containerRef}
      className="tradingview-widget-container gb-tv-wrap"
      aria-label={`Grafik TradingView ${tvSymbol}`}
    />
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
    text: "Kirim nomor akun Anda. Admin memeriksanya di portal IB, lalu level Anda naik menjadi Verified.",
  },
  {
    icon: "grid",
    title: "Akses alat lebih lengkap",
    text: "Verified membuka Dashboard Akun dan sinyal EA. VIP membuka akses Quantum DOM.",
  },
];

const CHECKIN_BONUS = ["1x", "1,5x", "2x"];

export default function HomePage() {
  const { user, loading } = useAuth();
  const [partners, setPartners] = useState<Partner[] | null>(null);
  const [symbolKey, setSymbolKey] = useState<SymbolKey>("xau");
  const [interval, setInterval] = useState<IntervalKey>("15");

  useEffect(() => {
    fetch("/api/member/partners")
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d: { items: Partner[] }) => setPartners(d.items))
      .catch(() => setPartners([]));
  }, []);

  const tools = MODULES.filter((m) => m.ready);
  const activeSymbol =
    CHART_SYMBOLS.find((s) => s.key === symbolKey) ?? CHART_SYMBOLS[0];

  return (
    <div className="gb-page">
      {/* hero */}
      <section className="gb-hero">
        <div className="gb-hero-copy">
          <span className="gb-eyebrow">
            <Icon name="trending-up" size={15} /> Komunitas trader emas
          </span>
          <h1 className="gb-h1">
            Trading lebih terukur dengan <span>alat profesional</span>
          </h1>
          <p className="gb-lead">{BRAND.tagline}</p>
          <div className="gb-cta-row">
            <Link href="/partner" className="btn btn-primary btn-lg">
              Buka akun lewat partner <Icon name="arrow-right" size={18} />
            </Link>
            <Link href="/terminal" className="btn btn-outline btn-lg">
              {!loading && user ? "Buka alat trading" : "Lihat alat trading"}
            </Link>
          </div>
          <ul className="gb-facts">
            <li>
              <b>{tools.length}</b>
              <span>alat analisis</span>
            </li>
            <li>
              <b>{LEVELS.length}</b>
              <span>level akses</span>
            </li>
            <li>
              <b>Gratis</b>
              <span>untuk mulai</span>
            </li>
          </ul>
        </div>

        <div className="gb-hero-visual">
          <div className="gb-hero-card">
            <div className="gb-hero-card-head gb-tv-head">
              <div className="gb-tv-group" role="tablist" aria-label="Pilih market">
                <span className="gb-live" aria-hidden="true" />
                {CHART_SYMBOLS.map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    role="tab"
                    aria-selected={symbolKey === s.key}
                    onClick={() => setSymbolKey(s.key)}
                    className={`gb-tv-tab${symbolKey === s.key ? " is-active" : ""}`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <div className="gb-tv-group" role="tablist" aria-label="Pilih timeframe">
                {CHART_INTERVALS.map((tf) => (
                  <button
                    key={tf.key}
                    type="button"
                    role="tab"
                    aria-selected={interval === tf.key}
                    onClick={() => setInterval(tf.key)}
                    className={`gb-tv-tf${interval === tf.key ? " is-active" : ""}`}
                  >
                    {tf.label}
                  </button>
                ))}
              </div>
            </div>
            <TradingViewHeroChart
              tvSymbol={activeSymbol.tvSymbol}
              interval={interval}
            />
          </div>
        </div>
      </section>

      {/* alat trading */}
      <section className="gb-section">
        <div className="gb-section-head">
          <span className="gb-eyebrow">Alat Trading</span>
          <h2>Semua yang Anda butuhkan untuk menganalisis pasar</h2>
          <p>
            Seluruh modul analisis terintegrasi dalam satu terminal. Akses
            terbuka otomatis sesuai level akun Anda.
          </p>
        </div>
        <div className="gb-grid-tools">
          {tools.map((m) => {
            const need = LEVELS.find((l) => l.key === m.minLevel) ?? LEVELS[0];
            return (
              <Link key={m.key} href="/terminal" className="gb-feature">
                <span className="gb-feature-icon">
                  <Icon name={m.iconName} size={24} />
                </span>
                <h3>{m.title}</h3>
                <p>{m.desc}</p>
                <span className="gb-feature-foot">
                  <span className="gb-feature-meta">
                    <LevelBadge level={need.key} size={14} />
                    <span className="gb-muted">
                      {need.key === "member" ? "Gratis" : "dan di atasnya"}
                    </span>
                  </span>
                  <span className="gb-feature-arrow" aria-hidden="true">
                    <Icon name="arrow-right" size={16} />
                  </span>
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* banner promo */}
      <Link href={BRAND.promo.href} className="gb-banner">
        <span className="gb-banner-icon">
          <Icon name="megaphone" size={22} />
        </span>
        <span className="gb-banner-text">
          <small>{BRAND.promo.eyebrow}</small>
          <b>{BRAND.promo.title}</b>
          <span>{BRAND.promo.text}</span>
        </span>
        <span className="gb-banner-cta">
          {BRAND.promo.cta} <Icon name="arrow-right" size={16} />
        </span>
      </Link>

      {/* partner */}
      <section className="gb-section">
        <div className="gb-section-head">
          <span className="gb-eyebrow">Partner</span>
          <h2>Broker dan prop firm rekomendasi</h2>
          <p>
            Daftar lewat link partner kami tanpa biaya tambahan. Akun yang
            terverifikasi otomatis menaikkan level akses Anda.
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

      {/* cara bergabung */}
      <section className="gb-section">
        <div className="gb-section-head">
          <span className="gb-eyebrow">Cara bergabung</span>
          <h2>Empat langkah menuju akses penuh</h2>
        </div>
        <ol className="gb-steps">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <span className="gb-step-num">0{i + 1}</span>
              <span className="gb-step-icon">
                <Icon name={s.icon} size={22} />
              </span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* perbandingan level */}
      <section className="gb-section">
        <div className="gb-section-head">
          <span className="gb-eyebrow">Level member</span>
          <h2>Apa yang terbuka di setiap level</h2>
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
                style={{ borderColor: l.color + "55" }}
              >
                <div className="gb-levelcard-head">
                  <LevelBadge level={l.key} size={18} />
                  <span className="gb-levelcard-count">
                    {unlocked.length} alat
                  </span>
                </div>
                <p>{l.how}</p>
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

      {/* rewards (sekunder) */}
      <section className="gb-rewards-strip">
        <span className="gb-rewards-icon">
          <Icon name="gift" size={24} />
        </span>
        <div>
          <h3>Rewards untuk member</h3>
          <p>
            Kumpulkan poin dari check-in harian, misi, dan gacha kartu untuk
            klaim reward tambahan sebagai member aktif.
          </p>
        </div>
        <Link href="/hiburan" className="btn btn-outline">
          Lihat rewards
        </Link>
      </section>
    </div>
  );
}
