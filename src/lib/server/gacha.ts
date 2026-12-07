import "server-only";
import { randomInt } from "node:crypto";
import type { DocumentData } from "firebase-admin/firestore";
import { RARITY_RANK, type Rarity } from "@/lib/gacha-constants";

export type PoolEntry = {
  id: string;
  title: string;
  rarity: Rarity;
  weight: number;
  stock: number | null; // null = tak terbatas
};

export type Reward = { id: string; title: string; rarity: Rarity };

export type SessionOut = {
  id: string;
  packageId: string;
  packageName: string;
  cost: number;
  count: number;
  reward: Reward; // kartu terbaik (untuk animasi)
  rewards: Reward[]; // semua kartu (1 atau 10)
  status: string;
  createdAt: string;
};

export function available(pool: PoolEntry[]) {
  return pool.filter((e) => e.stock === null || e.stock > 0);
}

// Undian berbobot memakai crypto.randomInt (server-side)
function weighted(entries: PoolEntry[]): PoolEntry | null {
  const total = entries.reduce((s, e) => s + e.weight, 0);
  if (total <= 0) return null;
  let r = randomInt(0, total);
  for (const e of entries) {
    if (r < e.weight) return e;
    r -= e.weight;
  }
  return null;
}

export function pickEntry(pool: PoolEntry[]): PoolEntry | null {
  return weighted(available(pool));
}

// Untuk garansi: hanya kartu dengan rarity minimal tertentu
export function pickAtLeast(pool: PoolEntry[], minRank: number): PoolEntry | null {
  return weighted(available(pool).filter((e) => RARITY_RANK[e.rarity] >= minRank));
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

export function bestOf(rewards: Reward[]): Reward {
  let best = rewards[0];
  for (const r of rewards) if (RARITY_RANK[r.rarity] > RARITY_RANK[best.rarity]) best = r;
  return best;
}

export function sessionOut(id: string, d: DocumentData): SessionOut {
  const rewards = ((d.rewards as Reward[] | undefined) ?? (d.reward ? [d.reward as Reward] : [])) as Reward[];
  return {
    id,
    packageId: d.packageId,
    packageName: d.packageName,
    cost: d.cost,
    count: (d.count as number) ?? rewards.length ?? 1,
    reward: d.reward as Reward,
    rewards,
    status: d.status,
    createdAt: d.createdAt,
  };
}
