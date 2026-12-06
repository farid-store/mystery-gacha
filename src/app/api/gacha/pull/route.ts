import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";
import { pickEntry, sessionOut, type PoolEntry, type SessionOut } from "@/lib/server/gacha";
import { readJson, str, bad } from "@/lib/validate";
import { INITIAL_CREDITS, PULL_COOLDOWN_MS } from "@/lib/gacha-constants";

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

      const credits = typeof ud.credits === "number" ? ud.credits : INITIAL_CREDITS;
      if (credits < pk.cost) return { error: "Kredit tidak cukup.", code: 402 };

      const pool = (pk.pool ?? []) as PoolEntry[];
      const win = pickEntry(pool);
      if (!win) return { error: "Stok hadiah paket ini habis.", code: 409 };

      const newPool = pool.map((e) =>
        e.id === win.id && e.stock !== null ? { ...e, stock: e.stock - 1 } : e
      );
      const now = new Date(nowMs).toISOString();

      const session = {
        userId: user.uid,
        packageId,
        packageName: pk.name as string,
        cost: pk.cost as number,
        reward: { id: win.id, title: win.title, rarity: win.rarity },
        poolVersion: (pk.poolVersion as number) ?? 1,
        // Snapshot konfigurasi pool yang dipakai (untuk audit)
        poolSnapshot: pool.map((e) => ({ id: e.id, weight: e.weight, stock: e.stock })),
        status: "pending",
        createdAt: now,
      };

      tx.update(pRef, { pool: newPool });
      tx.set(
        uRef,
        {
          credits: credits - pk.cost,
          lastPullAt: nowMs,
          pendingSessionId: sessionId,
          updatedAt: now,
        },
        { merge: true }
      );
      tx.set(sRef, session);
      return { session: sessionOut(sessionId, session) };
    });

    if (res.error) return new Response(res.error, { status: res.code ?? 400 });
    return Response.json({ session: res.session, resumed: res.resumed ?? false });
  } catch (e) {
    return handleError(e);
  }
}
