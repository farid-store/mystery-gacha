"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useToast } from "@/components/Toast";
import { Icon, LevelBadge, type IconName } from "@/components/Icon";
import { PartnerCard } from "@/components/PartnerCard";
import { LiveAdminPortfolio } from "@/components/LiveAdminPortfolio";
import { BRAND, LEVELS, LEVEL_RANK } from "@/lib/brand";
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
    text: "Kirim nomor akun Anda. Admin memeriksanya di portal IB, lalu level Anda naik menjadi Verified.",
  },
  {
    icon: "grid",
    title: "Akses alat lebih lengkap",
    text: "Verified membuka Dashboard Akun dan sinyal EA. VIP membuka akses Quantum DOM.",
  },
];

const GATE_PERKS = [
  "Daftar 1 klik dengan akun Google, tanpa formulir panjang",
  "Langsung buka grafik live XAU/USD, US100, Terminal Chart & Backtest Lab",
  "Gratis mulai di level Member, naik level kapan saja lewat partner",
];

const CHECKIN_BONUS = ["1x", "1,5x", "2x"];

export default function HomePage() {
  const { user, loading, login } = useAuth();
  const toast = useToast();
  const [partners, setPartners] = useState<Partner[] | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const tools = MODULES.filter((m) => m.ready);

  useEffect(() => {
    if (!user) {
      setPartners(null);
      return;
    }
    fetch("/api/member/partners")
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d: { items: Partner[] }) => setPartners(d.items))
      .catch(() => setPartners([]));
  }, [user]);

  async function handleLogin() {
    if (authBusy) return;
    setAuthBusy(true);
    try {
      await login();
    } catch (e) {
      const msg = (e as Error)?.message;
      if (msg && !msg.includes("popup-closed-by-user")) {
        toast("Gagal masuk dengan Google. Coba lagi.", "err");
      }
    } finally {
      setAuthBusy(false);
    }
  }

  /* 1. Loading sesi */
  if (loading) {
    return (
      <div className="gb-page" aria-busy="true" aria-label="Memeriksa sesi akun">
        <div className="gb-gate-loading">
          <div className="skeleton" style={{ height: 200 }} />
          <div className="gb-grid-2">
            <div className="skeleton" style={{ height: 360 }} />
            <div className="skeleton" style={{ height: 360 }} />
          </div>
        </div>
      </div>
    );
  }

  /* 2. Belum login — gerbang pendaftaran terkunci */
  if (!user) {
    return (
      <div className="gb-page">
        <section className="gb-gate-hero">
          <div className="gb-gate-copy">
            <span className="gb-eyebrow">
              <Icon name="lock" size={14} /> Akses Khusus Member
            </span>
            <h1 className="gb-h1">
              Trading lebih terukur dengan <span>alat profesional</span>
            </h1>
            <p className="gb-lead">{BRAND.tagline}</p>

            <ul className="gb-gate-perks">
              {GATE_PERKS.map((perk) => (
                <li key={perk}>
                  <span className="gb-yes">
                    <Icon name="check" size={16} strokeWidth={2.5} />
                  </span>
                  <span>{perk}</span>
                </li>
              ))}
            </ul>

            <div className="gb-cta-row">
              <button
                type="button"
                className="btn btn-primary btn-lg"
                disabled={authBusy}
                onClick={handleLogin}
              >
                {authBusy ? "Menyiapkan akun..." : "Daftar / Masuk dengan Google"}
                <Icon name="arrow-right" size={18} />
              </button>
            </div>
            <p className="gb-gate-footnote">
              Akun baru otomatis aktif saat pertama kali masuk dengan Google. Gratis tanpa kartu kredit.
            </p>
          </div>

          <div className="gb-gate-preview">
            <div className="gb-gate-preview-blur" aria-hidden="true">
              <div className="gb-gate-mock-head">
                <span className="gb-tv-title">
                  <span className="gb-live" />
                  <b>XAU/USD &amp; US100</b>
                </span>
                <span className="gb-tv-sub">Live Terminal</span>
              </div>
              <div className="gb-gate-mock-bars">
                {[36, 52, 44, 66, 58, 76, 68, 86, 78, 92, 84, 96].map((h, i) => (
                  <span
                    key={i}
                    className={i % 3 === 1 ? "is-down" : "is-up"}
                    style={{ height: `${h}%` }}
                  />
                ))}
              </div>
              <div className="gb-gate-mock-stats">
                <div>
                  <b>{tools.length}</b>
                  <span>Alat analisis</span>
                </div>
                <div>
                  <b>{LEVELS.length}</b>
                  <span>Level akses</span>
                </div>
                <div>
                  <b>Gratis</b>
                  <span>Level Member</span>
                </div>
              </div>
            </div>

            <div className="gb-gate-overlay">
              <span className="gb-gate-lock">
                <Icon name="lock" size={24} />
              </span>
              <h2>Halaman utama terkunci</h2>
              <p>
                Masuk atau daftar akun gratis untuk membuka grafik live XAU/USD,
                US100, alat analisis, dan daftar partner resmi.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                disabled={authBusy}
                onClick={handleLogin}
              >
                {authBusy ? "Memproses..." : "Buka Akses Gratis"}
                <Icon name="arrow-right" size={16} />
              </button>
            </div>
          </div>
        </section>

        {/* Teaser modul terkunci */}
        <section className="gb-section">
          <div className="gb-section-head">
            <span className="gb-eyebrow">Yang Anda Dapatkan</span>
            <h2>{tools.length} alat analisis siap pakai setelah masuk</h2>
            <p>
              Klik modul mana saja untuk langsung mendaftar gratis dengan akun Google Anda.
            </p>
          </div>
          <div className="gb-grid-tools">
            {tools.map((m) => {
              const need = LEVELS.find((l) => l.key === m.minLevel) ?? LEVELS[0];
              return (
                <button
                  key={m.key}
                  type="button"
                  onClick={handleLogin}
                  disabled={authBusy}
                  className="gb-feature gb-feature-locked"
                >
                  <div className="gb-tool-head">
                    <span className="gb-feature-icon">
                      <Icon name={m.iconName} size={24} />
                    </span>
                    <span className="gb-lock-pill">
                      <Icon name="lock" size={13} /> Terkunci
                    </span>
                  </div>
                  <h3>{m.title}</h3>
                  <p>{m.desc}</p>
                  <span className="gb-feature-foot">
                    <span className="gb-feature-meta">
                      <LevelBadge level={need.key} size={14} />
                      <span className="gb-muted">
                        {need.key === "member" ? "Gratis saat daftar" : "dan di atasnya"}
                      </span>
                    </span>
                    <span className="gb-feature-arrow" aria-hidden="true">
                      <Icon name="arrow-right" size={16} />
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Langkah bergabung */}
        <section className="gb-section">
          <div className="gb-section-head">
            <span className="gb-eyebrow">Cara bergabung</span>
            <h2>Mulai gratis, naik level kapan saja</h2>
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

        {/* CTA penutup */}
        <section className="gb-gate-cta-strip">
          <div>
            <span className="gb-eyebrow">Siap mulai?</span>
            <h3>Buat akun Golden Break gratis sekarang</h3>
            <p>
              Cukup masuk dengan Google—tidak perlu isi formulir, langsung bisa mengakses dashboard utama.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-lg"
            disabled={authBusy}
            onClick={handleLogin}
          >
            {authBusy ? "Menyiapkan akun..." : "Daftar dengan Google"}
            <Icon name="arrow-right" size={18} />
          </button>
        </section>
      </div>
    );
  }

  /* 3. Sudah login — halaman utama penuh */
  return (
    <div className="gb-page">
      {/* hero + 2 chart realtime terpisah */}
      <section className="gb-hero">
        <div className="gb-hero-top">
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
                Buka alat trading
              </Link>
            </div>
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

      {/* transparansi statistik portofolio akun live otomatis */}
      <LiveAdminPortfolio />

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
