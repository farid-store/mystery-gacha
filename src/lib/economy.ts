// Hadiah check-in hari ke-1..7 (siklus berulang)
export const DAILY_REWARDS = [5, 5, 10, 10, 15, 15, 50] as const;

// Pengali bonus check-in menurut level
export const CHECKIN_MULT: Record<"member" | "verified" | "vip", number> = {
  member: 1,
  verified: 1.5,
  vip: 2,
};

// Referral
export const REFERRAL_BONUS = 20; // untuk masing-masing pihak
export const REFERRAL_WINDOW_DAYS = 7; // kode hanya bisa dipakai di 7 hari pertama akun
export const REFERRAL_MAX = 50; // maksimum teman per pengguna

// Hari dihitung memakai WIB (UTC+7)
const WIB_OFFSET_MS = 7 * 3600 * 1000;

export function wibDay(ms: number = Date.now()): string {
  return new Date(ms + WIB_OFFSET_MS).toISOString().slice(0, 10);
}
