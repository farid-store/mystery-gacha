export function bad(message: string): never {
  throw new Response(message, { status: 400 });
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const body = await req.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) bad("Body harus berupa objek JSON.");
    return body as Record<string, unknown>;
  } catch (e) {
    if (e instanceof Response) throw e;
    return bad("Body bukan JSON yang valid.");
  }
}

export function str(v: unknown, max: number, field: string, required = true): string {
  if (v === undefined || v === null || v === "") {
    if (required) bad(`${field} wajib diisi.`);
    return "";
  }
  if (typeof v !== "string") bad(`${field} harus berupa teks.`);
  const s = (v as string).trim();
  if (required && !s) bad(`${field} wajib diisi.`);
  if (s.length > max) bad(`${field} maksimal ${max} karakter.`);
  return s;
}

export function oneOf<T extends string>(v: unknown, list: readonly T[], field: string): T {
  if (typeof v !== "string" || !list.includes(v as T)) bad(`${field} tidak valid.`);
  return v as T;
}

export function isoDate(v: unknown, field: string): string | null {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "string") bad(`${field} tidak valid.`);
  const d = new Date(v as string);
  if (isNaN(d.getTime())) bad(`${field} bukan tanggal yang valid.`);
  return d.toISOString();
}

// Hanya izinkan link internal (cegah open redirect): harus diawali "/" dan bukan "//"
export function internalLink(v: unknown, field: string): string | null {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "string") bad(`${field} tidak valid.`);
  const s = (v as string).trim();
  if (!s.startsWith("/") || s.startsWith("//") || s.includes("\\") || s.length > 200) {
    bad(`${field} harus berupa path internal, misalnya /events.`);
  }
  return s;
}

// Link eksternal: wajib https
export function httpsUrl(v: unknown, field: string): string | null {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "string") bad(`${field} tidak valid.`);
  const s = (v as string).trim();
  if (s.length > 500) bad(`${field} terlalu panjang.`);
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return bad(`${field} bukan URL yang valid.`);
  }
  if (u.protocol !== "https:") bad(`${field} harus diawali https://`);
  return u.toString();
}

export function int(v: unknown, min: number, max: number, field: string): number {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isInteger(n) || n < min || n > max) {
    bad(`${field} harus bilangan bulat ${min} sampai ${max}.`);
  }
  return n as number;
}

export const EVENT_STATUSES = ["draft", "scheduled", "active", "ended", "archived"] as const;
export const CHALLENGE_STATUSES = ["draft", "active", "paused", "ended", "archived"] as const;
export const VERIFICATIONS = ["honor", "code", "manual"] as const;
export const REWARD_TYPES = ["url", "code", "text"] as const;
export const NOTIF_CATEGORIES = [
  "events_giveaways",
  "new_challenges",
  "reward_updates",
  "account_security",
  "announcements",
  "live_chat",
  "ticket_support",
  "community",
  "payments",
  "partners_ib",
  "pdf_module",
  "membership_vip",
  "rewards_gacha",
  "price_alert",
  "market_analysis",
] as const;
