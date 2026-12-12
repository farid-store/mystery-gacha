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
        <div>
          <h3>{p.name}</h3>
          <span className="gb-tag">{p.kind === "prop" ? "Prop Firm" : "Broker"}</span>
        </div>
      </div>

      {p.tagline && <p className="gb-partner-tag">{p.tagline}</p>}
      {p.instructions && <p className="gb-partner-note">{p.instructions}</p>}

      <div className="gb-partner-unlock">
        <Icon name="lock" size={15} />
        <span>Setelah terverifikasi: level</span>
        <LevelBadge level={p.grantLevel} size={14} />
      </div>

      {p.code && (
        <div className="gb-code">
          <span>
            Kode promo <b>{p.code}</b>
          </span>
          <button className="gb-iconbtn sm" onClick={() => copy(p.code)} aria-label="Salin kode promo">
            <Icon name="copy" size={16} />
          </button>
        </div>
      )}

      <button className="btn btn-primary" onClick={() => openPartner(p, user)}>
        Buka akun <Icon name="external" size={16} />
      </button>
    </article>
  );
}
