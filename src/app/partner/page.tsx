"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";
import { Icon, type IconName } from "@/components/Icon";
import { PartnerCard } from "@/components/PartnerCard";
import { BRAND } from "@/lib/brand";
import type { Partner } from "@/lib/partner";

const STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: "link", title: "Buka akun", text: "Klik Buka akun pada partner pilihan Anda dan selesaikan pendaftaran di situs partner." },
  { icon: "shield-check", title: "Kirim nomor akun", text: "Setelah akun aktif, kirim nomor akun MT5 Anda lewat halaman Akun Member." },
  { icon: "check", title: "Verifikasi admin", text: "Admin memeriksa akun Anda di portal IB. Setelah disetujui, level Anda naik otomatis." },
];

export default function PartnerPage() {
  const { user } = useAuth();
  const [partners, setPartners] = useState<Partner[] | null>(null);

  useEffect(() => {
    fetch("/api/member/partners")
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d: { items: Partner[] }) => setPartners(d.items))
      .catch(() => setPartners([]));
  }, []);

  return (
    <div className="gb-page">
      <div className="gb-pagehead">
        <span className="gb-eyebrow">Partner</span>
        <h1>Buka akun lewat partner rekomendasi</h1>
        <p>Daftar lewat link partner kami, kirim nomor akun Anda, dan naikkan level untuk membuka Dashboard Akun dan sinyal EA.</p>
      </div>

      <ol className="gb-steps three">
        {STEPS.map((s, i) => (
          <li key={s.title}>
            <span className="gb-step-num">{i + 1}</span>
            <span className="gb-step-icon"><Icon name={s.icon} size={22} /></span>
            <h3>{s.title}</h3>
            <p>{s.text}</p>
          </li>
        ))}
      </ol>

      <Link href={BRAND.promo.href === "/partner" ? "/member#verifikasi" : BRAND.promo.href} className="gb-banner">
        <span className="gb-banner-icon"><Icon name="percent" size={22} /></span>
        <span className="gb-banner-text">
          <small>{BRAND.promo.eyebrow}</small>
          <b>Sudah punya akun partner?</b>
          <span>Kirim nomor akun Anda sekarang untuk diverifikasi dan naik level.</span>
        </span>
        <span className="gb-banner-cta">Kirim verifikasi <Icon name="arrow-right" size={16} /></span>
      </Link>

      {partners === null && <div className="skeleton" style={{ height: 240 }} />}
      {partners && partners.length === 0 && (
        <div className="gb-empty">
          <Icon name="link" size={22} />
          <p>Belum ada partner yang aktif. Cek lagi nanti.</p>
        </div>
      )}
      {partners && partners.length > 0 && (
        <div className="gb-grid-3">
          {partners.map((p) => (
            <PartnerCard key={p.id} partner={p} user={user} />
          ))}
        </div>
      )}

      <p className="gb-note">
        <Icon name="info" size={16} /> {BRAND.disclaimer}
      </p>
    </div>
  );
}
