"use client";

import type { User } from "firebase/auth";
import { Icon, LevelBadge } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import { openPartner, type Partner } from "@/lib/partner";

export function PartnerCard({ partner: p, user }: { partner: Partner; user: User | null }) {
  const toast = useToast();

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast("Kode promo disalin.", "ok");
    } catch {
      toast("Gagal menyalin. Salin manual ya.", "err");
    }
  }

  return (
    <article className="gb-partner">
      <div className="gb-partner-head">
        {p.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.logo} alt="" width={48} height={48} referrerPolicy="no-referrer" />
        ) : (
          <span className="gb-partner-mono" aria-hidden="true">{p.name.slice(0, 1).toUpperCase()}</span>
        )}
        <div className="gb-partner-title">
          <h3 title={p.name}>{p.name}</h3>
          <span className="gb-partner-kind">{p.kind === "prop" ? "Prop Firm" : "Broker"}</span>
        </div>
      </div>

      {p.tagline && <p className="gb-partner-tag">{p.tagline}</p>}
      {p.instructions && <p className="gb-partner-note">{p.instructions}</p>}

      <div className="gb-partner-unlock" aria-label={`Setelah terverifikasi, level ${p.grantLevel}`}>
        <Icon name="lock" size={13} />
        <span>Setelah terverifikasi:</span>
        <LevelBadge level={p.grantLevel} size={12} />
      </div>

      <div className="gb-partner-actions">
        {p.code ? (
          <div className="gb-code">
            <span>Kode promo <b>{p.code}</b></span>
            <button className="gb-iconbtn sm" onClick={() => copy(p.code)} aria-label="Salin kode promo">
              <Icon name="copy" size={15} />
            </button>
          </div>
        ) : <span className="gb-partner-no-code" aria-hidden="true" />}
        <button className="btn btn-primary" onClick={() => openPartner(p, user)}>
          Buka akun <Icon name="external" size={15} />
        </button>
      </div>
    </article>
  );
}
