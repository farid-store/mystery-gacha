import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";
import {
  pickEntry, pickAtLeast, bestOf, sessionOut,
  type PoolEntry, type Reward, type SessionOut,
} from "@/lib/server/gacha";
import { readJson, str, int, bad } from "@/lib/validate";
import { notifyUser } from "@/lib/server/notifications";
import {
  INITIAL_CREDITS, PULL_COOLDOWN_MS, MULTI_PULL, RARITY_RANK, type Rarity,
} from "@/lib/gacha-constants";

export const dynamic = "force-dynamic";

type R = { error?: string; code?: number; session?: SessionOut; resumed?: boolean };

export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const b = await readJson(req);
    const packageId = str(b.packageId, 100, "packageId");
    if (packageId.includes("/")) bad("packageId tidak valid.");
    const requestId = str(b.requestId, 64, "requestId");
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(requestId)) bad("requestId tidak valid.");

    const countRaw = b.count;
    const count =
      countRaw === undefined || countRaw === null || countRaw === ""
        ? 1
        : int(countRaw, 1, MULTI_PULL, "Jumlah");
    if (count !== 1 && count !== MULTI_PULL) bad(`Jumlah harus 1 atau ${MULTI_PULL}.`);

    const db = adminDb();
    const sessionId = `${user.uid}_${requestId}`;

    const res = await db.runTransaction(async (tx): Promise<R> => {
      const sRef = db.collection("gachaSessions").doc(sessionId);
      const uRef = db.collection("users").doc(user.uid);
      const pRef = db.collection("gachaPackages").doc(packageId);
      const [s, u, p] = await Promise.all([tx.get(sRef), tx.get(uRef), tx.get(pRef)]);

      // Idempotent: requestId yang sama => sesi yang sama, tanpa undian ulang
      if (s.exists) return { session: sessionOut(s.id, s.data()!) };

      const ud = u.exists ? u.data()! : {};

      // Masih ada paket yang belum dibuka => lanjutkan, jangan undi lagi
      if (ud.pendingSessionId) {
        const ps = await tx.get(db.collection("gachaSessions").doc(ud.pendingSessionId as string));
        if (ps.exists && ps.data()?.status === "pending") {
          return { session: sessionOut(ps.id, ps.data()!), resumed: true };
        }
      }

      const nowMs = Date.now();
      if (typeof ud.lastPullAt === "number" && nowMs - ud.lastPullAt < PULL_COOLDOWN_MS) {
        return { error: "Terlalu cepat. Coba lagi sebentar.", code: 429 };
      }

      if (!p.exists) return { error: "Paket tidak ditemukan.", code: 404 };
      const pk = p.data()!;
      if (pk.status !== "active") return { error: "Paket sedang tidak tersedia.", code: 400 };

      const now = new Date(nowMs).toISOString();
      if (pk.startAt && now < (pk.startAt as string)) return { error: "Paket ini belum dibuka.", code: 400 };
      if (pk.endAt && now > (pk.endAt as string)) return { error: "Paket ini sudah berakhir.", code: 400 };

      const credits = typeof ud.credits === "number" ? ud.credits : INITIAL_CREDITS;
      const totalCost = (pk.cost as number) * count;
      if (credits < totalCost) return { error: "Kredit tidak cukup.", code: 402 };

      const pool = (pk.pool ?? []) as PoolEntry[];
      const pityRarity = (pk.pityRarity ?? null) as Rarity | null;
      const pityEvery = (pk.pityEvery ?? null) as number | null;
      const pityMap = (ud.pity ?? {}) as Record<string, number>;
      let counter = typeof pityMap[packageId] === "number" ? pityMap[packageId] : 0;

      let cur = pool;
      const wins: PoolEntry[] = [];
      for (let i = 0; i < count; i++) {
        let win: PoolEntry | null = null;
        // Garansi: pada undian ke-N pasti keluar rarity minimal tertentu
        if (pityRarity && pityEvery && counter + 1 >= pityEvery) {
          win = pickAtLeast(cur, RARITY_RANK[pityRarity]);
        }
        if (!win) win = pickEntry(cur);
        if (!win) {
          return {
            error: count > 1 ? "Stok hadiah tidak cukup untuk 10x. Coba 1x." : "Stok hadiah paket ini habis.",
            code: 409,
          };
        }
        wins.push(win);
        const w = win;
        cur = cur.map((e) => (e.id === w.id && e.stock !== null ? { ...e, stock: e.stock - 1 } : e));
        if (pityRarity) {
          counter = RARITY_RANK[w.rarity] >= RARITY_RANK[pityRarity] ? 0 : counter + 1;
        }
      }

      const rewards: Reward[] = wins.map((w) => ({ id: w.id, title: w.title, rarity: w.rarity }));
      const session = {
        userId: user.uid,
        packageId,
        packageName: pk.name as string,
        cost: totalCost,
        count,
        reward: bestOf(rewards),
        rewards,
        poolVersion: (pk.poolVersion as number) ?? 1,
        // Snapshot konfigurasi pool yang dipakai (untuk audit)
        poolSnapshot: pool.map((e) => ({ id: e.id, weight: e.weight, stock: e.stock })),
        pitySnapshot: pityRarity ? { rarity: pityRarity, every: pityEvery, counterBefore: pityMap[packageId] ?? 0 } : null,
        status: "pending",
        createdAt: now,
      };

      tx.update(pRef, { pool: cur });
      tx.set(
        uRef,
        {
          credits: credits - totalCost,
          lastPullAt: nowMs,
          pendingSessionId: sessionId,
          updatedAt: now,
          ...(pityRarity ? { pity: { [packageId]: counter } } : {}),
        },
        { merge: true }
      );
      tx.set(sRef, session);
      return { session: sessionOut(sessionId, session) };
    });

    if (res.error) return new Response(res.error, { status: res.code ?? 400 });
    if (res.session) await notifyUser({ userId: user.uid, title: "Hadiah Gacha diperoleh", body: `Anda memperoleh ${res.session.reward?.title ?? "hadiah baru"} dari paket ${res.session.packageName ?? "Gacha"}.`, category: "rewards_gacha", deepLink: "/gacha", notificationId: `gacha_reward_${sessionId}` });
    return Response.json({ session: res.session, resumed: res.resumed ?? false });
  } catch (e) {
    return handleError(e);
  }
}
