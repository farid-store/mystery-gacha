import Link from "next/link";
import { BRAND } from "@/lib/brand";

export function Footer() {
  return (
    <footer className="gb-footer">
      <div className="gb-footer-inner">
        <div className="gb-footer-brand">
          <div className="gb-logo-static">
            <span className="gb-logo-mark" aria-hidden="true">GB</span>
            <b>{BRAND.name}</b>
          </div>
          <p>{BRAND.tagline}</p>
        </div>
        <div className="gb-footer-links">
          <b>Navigasi</b>
          <Link href="/terminal">Alat Trading</Link>
          <Link href="/partner">Partner</Link>
          <Link href="/member">Akun Member</Link>
          <Link href="/hiburan">Rewards</Link>
        </div>
        <div className="gb-footer-note">
          <b>Peringatan risiko</b>
          <p>{BRAND.disclaimer}</p>
        </div>
      </div>
    </footer>
  );
}
