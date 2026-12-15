"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";
import { Icon, LevelBadge, type IconName } from "@/components/Icon";
import { PartnerCard } from "@/components/PartnerCard";
import { BRAND, LEVELS, LEVEL_RANK } from "@/lib/brand";
import type { Partner } from "@/lib/partner";
import { MODULES } from "@/terminal/meta";

// [open, close, low, high] pada skala 0-100. Ilustrasi saja, bukan data pasar.
const CANDLES: [number, number, number, number][] = [
  [40, 46, 38, 48], [46, 44, 42, 50], [44, 52, 43, 54], [52, 50, 47, 55], [50, 58, 49, 60], [58, 56, 53, 61],
  [56, 63, 55, 65], [63, 60, 58, 66], [60, 68, 59, 70], [68, 72, 66, 75], [72, 69, 66, 74], [69, 76, 68, 78],
  [76, 80, 74, 83], [80, 77, 75, 82], [77, 85, 76, 88], [85, 83, 80, 87], [83, 90, 82, 92], [90, 94, 88, 97],
];

const UP = "#2dd4a0";
const DOWN = "#ef5a6f";
const GOLD = "#e0b33a";

function HeroChart() {
  const W = 520;
  const H = 300;
  const pad = 22;
  const n = CANDLES.length;
  const step = (W - pad * 2) / n;
  const y = (v: number) => H - pad - (v / 100) * (H - pad * 2);
  const line = CANDLES.map((c, i) => `${pad + step * (i + 0.5)},${y((c[0] + c[1]) / 2)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="gb-chart" role="img" aria-label="Ilustrasi grafik candlestick">
      {[0, 1, 2, 3, 4].map((i) => (
        <line
          key={i}
          x1={pad}
          x2={W - pad}
          y1={pad + ((H - pad * 2) / 4) * i}
          y2={pad + ((H - pad * 2) / 4) * i}
          stroke="rgba(255,255,255,0.07)"
          strokeWidth={1}
        />
      ))}
      {CANDLES.map((c, i) => {
        const cx = pad + step * (i + 0.5);
        const color = c[1] >= c[0] ? UP : DOWN;
        const top = y(Math.max(c[0], c[1]));
        const h = Math.max(2, Math.abs(y(c[0]) - y(c[1])));
        return (
          <g key={i}>
            <line x1={cx} x2={cx} y1={y(c[3])} y2={y(c[2])} stroke={color} strokeWidth={1.5} />
            <rect x={cx - step * 0.28} y={top} width={step * 0.56} height={h} rx={1.5} fill={color} />
          </g>
        );
      })}
      <polyline points={line} fill="none" stroke={GOLD} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" opacity={0.9} />
    </svg>
  );
}

const STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: "user", title: "Daftar gratis", text: "Masuk dengan akun Google. Level Member langsung membuka Terminal Chart dan Backtest Lab." },
  { icon: "link", title: "Buka akun lewat partner", text: "Pilih broker atau prop firm rekomendasi dan daftar lewat link partner kami." },
  { icon: "shield-check", title: "Kirim untuk verifikasi", text: "Kirim nomor akun Anda. Admin memeriksanya di portal IB, lalu levelmu naik menjadi Verified." },
  { icon: "grid", title: "Akses alat lebih lengkap", text: "Verified membuka Dashboard Akun dan sinyal EA. VIP membuka Quantum DOM." },
];

export default function HomePage() {
  const { user, loading } = useAuth();
  const [partners, setPartners] = useState<Partner[] | null>(null);

  useEffect(() => {
    fetch("/api/member/partners")
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d: { items: Partner[] }) => setPartners(d.items))
      .catch(() => setPartners([]));
  }, []);

  const tools = MODULES.filter((m) => m.ready);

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
            <li><b>{tools.length}</b><span>alat analisis</span></li>
            <li><b>{LEVELS.length}</b><span>level akses</span></li>
            <li><b>Gratis</b><span>untuk mulai</span></li>
          </ul>
        </div>
        <div className="gb-hero-visual" aria-hidden="true">
          <div className="gb-hero-card">
            <div className="gb-hero-card-head">
              <span className="gb-live" />
              <b>XAU/USD</b>
              <small>Ilustrasi tampilan</small>
            </div>
            <HeroChart />
          </div>
        </div>
      </section>

      {/* banner promo */}
      <Link href={BRAND.promo.href} className="gb-banner">
        <span className="gb-banner-icon"><Icon name="megaphone" size={22} /></span>
        <span className="gb-banner-text">
          <small>{BRAND.promo.eyebrow}</small>
          <b>{BRAND.promo.title}</b>
          <span>{BRAND.promo.text}</span>
        </span>
        <span className="gb-banner-cta">{BRAND.promo.cta} <Icon name="arrow-right" size={16} /></span>
      </Link>

      {/* alat trading */}
      <section className="gb-section">
        <div className="gb-section-head">
          <span className="gb-eyebrow">Alat Trading</span>
          <h2>Semua yang Anda butuhkan untuk menganalisis pasar</h2>
          <p>Dipindahkan dari terminal Golden Break. Akses diatur menurut level Anda.</p>
        </div>
        <div className="gb-grid-4">
          {tools.map((m) => {
            const need = LEVELS.find((l) => l.key === m.minLevel) ?? LEVELS[0];
            return (
              <Link key={m.key} href="/terminal" className="gb-feature">
                <span className="gb-feature-icon"><Icon name={m.iconName} size={24} /></span>
                <h3>{m.title}</h3>
                <p>{m.desc}</p>
                <span className="gb-feature-foot">
                  <LevelBadge level={need.key} size={14} />
                  <span className="gb-muted">{need.key === "member" ? "Gratis" : "dan di atasnya"}</span>
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* partner */}
      <section className="gb-section">
        <div className="gb-section-head">
          <span className="gb-eyebrow">Partner</span>
          <h2>Broker dan prop firm rekomendasi</h2>
          <p>Daftar lewat link partner kami. Anda tidak membayar lebih, dan akun yang terverifikasi menaikkan level Anda.</p>
        </div>
        {partners === null && <div className="skeleton" style={{ height: 220 }} />}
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
          <div className="gb-center"><Link href="/partner" className="btn btn-outline">Lihat semua partner</Link></div>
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
              <span className="gb-step-num">{i + 1}</span>
              <span className="gb-step-icon"><Icon name={s.icon} size={22} /></span>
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
        <div className="gb-table-wrap">
          <table className="gb-matrix">
            <thead>
              <tr>
                <th>Fitur</th>
                {LEVELS.map((l) => (
                  <th key={l.key}><LevelBadge level={l.key} size={16} /></th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tools.map((m) => (
                <tr key={m.key}>
                  <td>
                    <span className="gb-cell-name"><Icon name={m.iconName} size={17} /> {m.title}</span>
                  </td>
                  {LEVELS.map((l) => (
                    <td key={l.key}>
                      {LEVEL_RANK[l.key] >= LEVEL_RANK[m.minLevel] ? (
                        <span className="gb-yes"><Icon name="check" size={18} strokeWidth={2.4} /></span>
                      ) : (
                        <span className="gb-dash">-</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
              <tr>
                <td><span className="gb-cell-name"><Icon name="gift" size={17} /> Bonus check-in harian</span></td>
                <td>1x</td>
                <td>1,5x</td>
                <td>2x</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="gb-grid-3 gb-levelcards">
          {LEVELS.map((l) => (
            <div className="gb-levelcard" key={l.key} style={{ borderColor: l.color + "55" }}>
              <LevelBadge level={l.key} size={18} />
              <p>{l.how}</p>
            </div>
          ))}
        </div>
      </section>

      {/* rewards (sekunder) */}
      <section className="gb-rewards-strip">
        <span className="gb-rewards-icon"><Icon name="gift" size={24} /></span>
        <div>
          <h3>Rewards untuk member</h3>
          <p>Check-in harian, misi, dan gacha kartu adalah bonus sampingan sebagai hiburan. Tidak mengganggu aktivitas trading Anda.</p>
        </div>
        <Link href="/hiburan" className="btn btn-outline">Lihat rewards</Link>
      </section>
    </div>
  );
}
