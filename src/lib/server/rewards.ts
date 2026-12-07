import "server-only";
import { FieldValue, type DocumentReference, type Transaction } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { INITIAL_CREDITS } from "@/lib/gacha-constants";
import type { PoolEntry } from "@/lib/server/gacha";

export function creditsOf(data: { credits?: unknown } | undefined): number {
  const c = data?.credits;
  return typeof c === "number" ? c : INITIAL_CREDITS;
}

export type RewardRead = {
  error?: string;
  code?: number;
  mode?: "shared" | "unique";
  type?: string;
  payload?: string;
  instructions?: string;
  rRef?: DocumentReference;
  iRef?: DocumentReference;
};

// Langkah 1 (SEMUA read): ambil hadiah yang akan diberikan.
// Mode "unique": ambil item berikutnya yang belum terpakai.
export async function readReward(tx: Transaction, rewardId: string): Promise<RewardRead> {
  const rRef = adminDb().collection("rewardSecrets").doc(rewardId);
  const r = await tx.get(rRef);
  if (!r.exists) return { error: "Hadiah tidak tersedia. Hubungi admin.", code: 500 };
  const rd = r.data()!;

  if (rd.mode === "unique") {
    const idx = (rd.nextIndex as number) ?? 0;
    if (idx >= ((rd.total as number) ?? 0)) return { error: "Stok hadiah sudah habis.", code: 409 };
    const iRef = rRef.collection("items").doc(String(idx).padStart(6, "0"));
    const it = await tx.get(iRef);
    if (!it.exists) return { error: "Item hadiah tidak ditemukan. Hubungi admin.", code: 500 };
    return {
      mode: "unique",
      type: rd.type as string,
      payload: it.data()!.payload as string,
      instructions: (rd.instructions as string) ?? "",
      rRef,
      iRef,
    };
  }

  if (((rd.claimed as number) ?? 0) >= ((rd.stock as number) ?? 0)) {
    return { error: "Stok hadiah sudah habis.", code: 409 };
  }
  return {
    mode: "shared",
    type: rd.type as string,
    payload: rd.payload as string,
    instructions: (rd.instructions as string) ?? "",
    rRef,
  };
}

// Langkah 2 (SEMUA write): potong stok / tandai item terpakai.
export function applyReward(tx: Transaction, d: RewardRead, uid: string, now: string) {
  if (!d.rRef) return;
  if (d.mode === "unique" && d.iRef) {
    tx.update(d.rRef, { nextIndex: FieldValue.increment(1), claimed: FieldValue.increment(1) });
    tx.update(d.iRef, { claimedBy: uid, claimedAt: now });
  } else {
    tx.update(d.rRef, { claimed: FieldValue.increment(1) });
  }
}

export function creditAmount(d: RewardRead): number {
  return d.type === "credits" ? Math.max(0, parseInt(d.payload ?? "0", 10) || 0) : 0;
}

/* ---------- kepemilikan kartu (dihitung dari riwayat undian di server) ---------- */

export async function ownedCounts(uid: string) {
  const snap = await adminDb().collection("gachaSessions").where("userId", "==", uid).limit(2000).get();
  const m = new Map<string, number>();
  for (const d of snap.docs) {
    const x = d.data();
    if (x.status !== "opened") continue;
    // Sesi 10x menyimpan banyak kartu di "rewards"; sesi lama hanya punya "reward".
    const rs = (x.rewards ?? (x.reward ? [x.reward] : [])) as { id: string }[];
    for (const r of rs) {
      const k = `${x.packageId}:${r.id}`;
      m.set(k, (m.get(k) ?? 0) + 1);
    }
  }
  return m;
}

export function progressOf(
  red: { type: string; packageId: string; entryId?: string | null; count?: number | null },
  owned: Map<string, number>,
  pool: PoolEntry[] | undefined
) {
  if (red.type === "card") {
    const need = red.count ?? 1;
    const have = Math.min(owned.get(`${red.packageId}:${red.entryId}`) ?? 0, need);
    return { have, need, eligible: have >= need };
  }
  const need = pool?.length ?? 0;
  const have = (pool ?? []).filter((e) => owned.has(`${red.packageId}:${e.id}`)).length;
  return { have, need, eligible: need > 0 && have >= need };
}
