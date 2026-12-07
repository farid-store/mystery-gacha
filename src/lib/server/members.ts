import "server-only";
import { adminDb } from "@/lib/firebase/admin";
import { INITIAL_CREDITS } from "@/lib/gacha-constants";
import { LEVEL_RANK, type LevelKey } from "@/lib/brand";

// Level yang berlaku sekarang (memperhitungkan masa berlaku)
export function effectiveLevel(d: { level?: unknown; levelExpiresAt?: unknown } | undefined): LevelKey {
  const raw = typeof d?.level === "string" ? d.level : "member";
  const lv: LevelKey = raw in LEVEL_RANK ? (raw as LevelKey) : "member";
  const exp = typeof d?.levelExpiresAt === "string" ? d.levelExpiresAt : null;
  if (exp && new Date().toISOString() > exp) return "member";
  return lv;
}

export function atLeast(level: LevelKey, min: LevelKey) {
  return LEVEL_RANK[level] >= LEVEL_RANK[min];
}

// Pastikan dokumen pengguna ada dan berisi data dasar. Aman dipanggil berulang.
export async function touchMember(user: { uid: string; email?: string; name?: string }) {
  const db = adminDb();
  const ref = db.collection("users").doc(user.uid);
  return db.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const d = (s.data() ?? {}) as Record<string, unknown>;
    const now = new Date().toISOString();
    const patch: Record<string, unknown> = {};
    if (typeof d.credits !== "number") patch.credits = INITIAL_CREDITS;
    if (!d.createdAt) patch.createdAt = now;
    if (!d.level) patch.level = "member";
    const email = user.email?.toLowerCase();
    if (email && d.emailLower !== email) {
      patch.email = user.email;
      patch.emailLower = email;
    }
    if (user.name && d.displayName !== user.name) patch.displayName = user.name;
    if (Object.keys(patch).length > 0) tx.set(ref, patch, { merge: true });
    return { ...d, ...patch } as Record<string, unknown>;
  });
}
