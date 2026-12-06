import "server-only";
import { randomInt } from "node:crypto";
import type { DocumentData } from "firebase-admin/firestore";
import type { Rarity } from "@/lib/gacha-constants";

export type PoolEntry = {
  id: string;
  title: string;
  rarity: Rarity;
  weight: number;
  stock: number | null; // null = tak terbatas
};

export type SessionOut = {
  id: string;
  packageId: string;
  packageName: string;
  cost: number;
  reward: { id: string; title: string; rarity: Rarity };
  status: string;
  createdAt: string;
};

export function available(pool: PoolEntry[]) {
  return pool.filter((e) => e.stock === null || e.stock > 0);
}

// Undian berbobot memakai crypto.randomInt (server-side)
export function pickEntry(pool: PoolEntry[]): PoolEntry | null {
  const avail = available(pool);
  const total = avail.reduce((s, e) => s + e.weight, 0);
  if (total <= 0) return null;
  let r = randomInt(0, total);
  for (const e of avail) {
    if (r < e.weight) return e;
    r -= e.weight;
  }
  return null;
}

// Peluang per rarity (persen) dari item yang masih tersedia
export function ratesOf(pool: PoolEntry[]) {
  const avail = available(pool);
  const total = avail.reduce((s, e) => s + e.weight, 0);
  const out: Record<string, number> = {};
  if (total <= 0) return out;
  for (const e of avail) out[e.rarity] = (out[e.rarity] ?? 0) + e.weight;
  for (const k of Object.keys(out)) out[k] = Math.round((out[k] / total) * 10000) / 100;
  return out;
}

export function sessionOut(id: string, d: DocumentData): SessionOut {
  return {
    id,
    packageId: d.packageId,
    packageName: d.packageName,
    cost: d.cost,
    reward: d.reward,
    status: d.status,
    createdAt: d.createdAt,
  };
}
