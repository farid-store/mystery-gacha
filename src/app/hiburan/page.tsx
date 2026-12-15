import Link from "next/link";
import { Icon, type IconName } from "@/components/Icon";

const ITEMS: { href: string; icon: IconName; title: string; text: string }[] = [
  { href: "/rewards", icon: "wallet", title: "Bonus dan check-in", text: "Check-in harian, kode promo, dan referral untuk menambah kredit." },
  { href: "/challenges", icon: "target", title: "Misi", text: "Selesaikan tugas dari admin lalu klaim hadiahnya." },
  { href: "/gacha", icon: "sparkles", title: "Gacha kartu", text: "Buka paket 3D dan kumpulkan kartu koleksi." },
  { href: "/collection", icon: "layers", title: "Koleksi", text: "Lihat semua kartu yang sudah Anda kumpulkan." },
  { href: "/events", icon: "calendar", title: "Event", text: "Event dan giveaway yang sedang berlangsung." },
];

export default function RewardsHubPage() {
  return (
    <div className="gb-page">
      <div className="gb-pagehead">
        <span className="gb-eyebrow">Rewards</span>
        <h1>Reward dan hiburan</h1>
        <p>
          Bonus sampingan untuk member. Kredit dan kartu bersifat virtual dan tidak bernilai uang. Fokus utama
          komunitas tetap alat dan analisis trading.
        </p>
      </div>
      <div className="gb-grid-3">
        {ITEMS.map((i) => (
          <Link key={i.href} href={i.href} className="gb-feature">
            <span className="gb-feature-icon"><Icon name={i.icon} size={24} /></span>
            <h3>{i.title}</h3>
            <p>{i.text}</p>
            <span className="gb-feature-foot">
              <span className="gb-link">Buka <Icon name="arrow-right" size={15} /></span>
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
