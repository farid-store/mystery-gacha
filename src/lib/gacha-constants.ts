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

export const PACKAGE_STATUSES = ["draft", "active", "archived"] as const;

// Kredit virtual untuk pengguna baru (bukan uang nyata)
export const INITIAL_CREDITS = 100;

// Jeda minimal antar undian per pengguna
export const PULL_COOLDOWN_MS = 1500;
