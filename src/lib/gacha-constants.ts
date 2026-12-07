export const RARITIES = ["common", "rare", "epic", "legendary"] as const;
export type Rarity = (typeof RARITIES)[number];

export const RARITY_LABEL: Record<Rarity, string> = {
  common: "Common",
  rare: "Rare",
  epic: "Epic",
  legendary: "Legendary",
};

export const RARITY_COLOR: Record<Rarity, string> = {
  common: "#9a9aa5",
  rare: "#3b82f6",
  epic: "#a855f7",
  legendary: "#f5b301",
};

export const RARITY_RANK: Record<Rarity, number> = {
  common: 0,
  rare: 1,
  epic: 2,
  legendary: 3,
};

export const PACKAGE_STATUSES = ["draft", "active", "archived"] as const;

// Kredit virtual untuk pengguna baru (bukan uang nyata)
export const INITIAL_CREDITS = 100;

// Jeda minimal antar undian per pengguna
export const PULL_COOLDOWN_MS = 1500;

// Buka banyak sekaligus (harga = jumlah x harga paket)
export const MULTI_PULL = 10;

// Warna foil paket
export const DEFAULT_FOIL = "#b3121f";
export const FOIL_PRESETS = [
  { label: "Merah", color: "#b3121f" },
  { label: "Emas", color: "#b8860b" },
  { label: "Biru", color: "#1d4ed8" },
  { label: "Ungu", color: "#7e22ce" },
  { label: "Hijau", color: "#15803d" },
  { label: "Pink", color: "#be185d" },
] as const;
