// Semua teks merek ada di sini. Ubah di satu tempat, seluruh web ikut berubah.
export const BRAND = {
  name: "Golden Break",
  suffix: "Member Hub",
  tagline:
    "Komunitas trader emas: alat analisis profesional, broker rekomendasi, dan reward untuk member.",
  // Tidak lagi ditampilkan ke member (agar tidak ada jalan pintas ke terminal lama).
  terminalUrl: "https://funded-journey-nu.vercel.app",
  // Link grup Telegram/WhatsApp (opsional, kosongkan bila belum ada)
  communityUrl: "",
  disclaimer:
    "Trading forex, emas, dan instrumen berleverage berisiko tinggi dan dapat menyebabkan kerugian melebihi modal. Konten di situs ini bersifat edukasi dan bukan saran investasi. Tautan partner adalah link afiliasi/IB: Anda tidak membayar lebih mahal, dan kami dapat menerima komisi bila Anda mendaftar lewat link tersebut. Kredit dan kartu reward bersifat virtual dan tidak bernilai uang.",
  // Banner promosi di Beranda dan halaman Partner (ubah sesuai promo yang berjalan)
  promo: {
    eyebrow: "Promo partner",
    title: "Buka akun lewat link partner, akses alat profesional setelah verifikasi",
    text: "Daftar lewat link partner kami, kirim nomor akun Anda, dan level Verified membuka Dashboard Akun beserta sinyalnya.",
    cta: "Lihat partner",
    href: "/partner",
  },
} as const;

export const LEVELS = [
  {
    key: "member",
    name: "Member",
    icon: "",
    color: "#9aa5b8",
    how: "Daftar dengan akun Google.",
    perks: [
      "Terminal Chart: chart multi-timeframe dan asisten AI",
      "Backtest Lab: replay pasar dan simulasi aturan prop firm",
      "Reward sampingan: check-in harian, misi, dan gacha",
    ],
  },
  {
    key: "verified",
    name: "Verified",
    icon: "",
    color: "#4cc9f0",
    how: "Buka akun broker lewat link partner kami, lalu kirim nomor akun untuk diverifikasi admin.",
    perks: [
      "Semua keuntungan Member",
      "Dashboard Akun: sinyal EA, key levels, liquidity, jurnal, dan analitik",
      "Bonus check-in harian 1,5x",
    ],
  },
  {
    key: "vip",
    name: "VIP",
    icon: "",
    color: "#f1c24f",
    how: "Ditetapkan admin untuk member aktif atau partner tertentu. Bisa memiliki masa berlaku.",
    perks: [
      "Semua keuntungan Verified",
      "Quantum DOM: order flow, sinyal realtime, dan Monte Carlo",
      "Bonus check-in harian 2x",
    ],
  },
] as const;

export type LevelKey = (typeof LEVELS)[number]["key"];

export const LEVEL_RANK: Record<LevelKey, number> = { member: 1, verified: 2, vip: 3 };

export function levelInfo(key: string) {
  return LEVELS.find((l) => l.key === key) ?? LEVELS[0];
}
