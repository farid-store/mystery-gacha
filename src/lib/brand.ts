// Semua teks merek ada di sini. Ubah di satu tempat, seluruh web ikut berubah.
export const BRAND = {
  name: "Golden Break",
  suffix: "Member Hub",
  tagline: "Komunitas trader emas: tools, misi, dan reward dalam satu tempat.",
  // Link terminal Anda (ubah bila alamatnya berbeda)
  terminalUrl: "https://funded-journey-nu.vercel.app",
  // Link grup Telegram/WhatsApp (opsional, kosongkan bila belum ada)
  communityUrl: "https://www.whatsapp.com/channel/0029VbD5ePjCsU9LhJOSCJ0g",
  disclaimer:
    "Tautan partner adalah link afiliasi/IB. Anda tidak membayar lebih mahal; kami mendapat komisi bila Anda mendaftar lewat link ini. Trading mengandung risiko kerugian dan bukan saran finansial. Kredit dan kartu di web ini bersifat virtual dan tidak bernilai uang.",
} as const;

export const LEVELS = [
  {
    key: "member",
    name: "Member",
    icon: "🥉",
    color: "#9a9aa5",
    how: "Daftar dengan akun Google.",
    perks: [
      "Check-in harian dan kredit gratis",
      "Gacha, koleksi kartu, dan misi",
      "Kode promo dan referral",
    ],
  },
  {
    key: "verified",
    name: "Verified",
    icon: "🥈",
    color: "#35e0ff",
    how: "Buka akun broker lewat link IB kami, lalu kirim nomor akunnya untuk diverifikasi.",
    perks: [
      "Semua keuntungan Member",
      "Akses area khusus Verified (diatur admin)",
      "Prioritas pada misi dan event tertentu",
    ],
  },
  {
    key: "vip",
    name: "VIP",
    icon: "👑",
    color: "#f5b301",
    how: "Diberikan admin atau lewat partner tertentu. Bisa memiliki masa berlaku.",
    perks: [
      "Semua keuntungan Verified",
      "Akses area VIP (diatur admin)",
      "Event dan hadiah eksklusif",
    ],
  },
] as const;

export type LevelKey = (typeof LEVELS)[number]["key"];

export const LEVEL_RANK: Record<LevelKey, number> = { member: 1, verified: 2, vip: 3 };

export function levelInfo(key: string) {
  return LEVELS.find((l) => l.key === key) ?? LEVELS[0];
}
