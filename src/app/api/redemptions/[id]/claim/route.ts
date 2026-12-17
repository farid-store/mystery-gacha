import { adminDb } from "@/lib/firebase/admin";
import { FieldValue } from "firebase-admin/firestore";
import { requireUser, handleError } from "@/lib/auth/server";
import { failIf, type TxResult } from "@/lib/server/challenges";
import type { PoolEntry } from "@/lib/server/gacha";
import {
  readReward, applyReward, creditAmount, creditsOf, ownedCounts, progressOf, type RewardRead,
} from "@/lib/server/rewards";
import { notifyUser } from "@/lib/server/notifications";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser(req);
    const { id } = await ctx.params;
    if (!id || id.includes("/")) return new Response("Not found", { status: 404 });
    const db = adminDb();

    const redRef = db.collection("redemptions").doc(id);
    const red = await redRef.get();
    if (!red.exists || red.data()!.status !== "active") {
      return new Response("Penukaran tidak tersedia.", { status: 404 });
    }
    const rd0 = red.data()!;

    // Kepemilikan kartu diperiksa di server dari riwayat undian
    // (kartu tidak bisa berkurang, jadi aman diperiksa sebelum transaksi).
    const pkg = await db.collection("gachaPackages").doc(rd0.packageId).get();
    const pool = pkg.exists ? ((pkg.data()!.pool ?? []) as PoolEntry[]) : undefined;
    const owned = await ownedCounts(user.uid);
    const pr = progressOf(
      { type: rd0.type, packageId: rd0.packageId, entryId: rd0.entryId, count: rd0.count },
      owned,
      pool
    );
    if (!pr.eligible) return new Response("Syarat penukaran belum terpenuhi.", { status: 403 });

    const res = await db.runTransaction(async (tx): Promise<TxResult> => {
      const claimRef = db.collection("redemptionClaims").doc(`${user.uid}_${id}`);
      const uRef = db.collection("users").doc(user.uid);
      const [cl, u] = await Promise.all([tx.get(claimRef), tx.get(uRef)]);
      if (cl.exists) return { ok: true, already: true }; // idempotent

      const rd: RewardRead = await readReward(tx, rd0.rewardId as string);
      if (rd.error) return { error: rd.error, code: rd.code };

      const now = new Date().toISOString();
      applyReward(tx, rd, user.uid, now);
      if (rd.type === "credits") {
        tx.set(
          uRef,
          { credits: creditsOf(u.data()) + creditAmount(rd), updatedAt: now, ...(u.exists ? {} : { createdAt: now }) },
          { merge: true }
        );
      }
      tx.set(claimRef, {
        userId: user.uid,
        redemptionId: id,
        rewardId: rd0.rewardId,
        rewardType: rd.type,
        payload: rd.payload,
        instructions: rd.instructions ?? "",
        claimedAt: now,
      });
      tx.update(redRef, { claimedCount: FieldValue.increment(1) });
      return { ok: true };
    });

    failIf(res);
    await notifyUser({ userId: user.uid, title: "Klaim reward berhasil", body: "Hadiah penukaran berhasil diklaim. Detail hadiah tersedia di halaman Rewards.", category: "rewards_gacha", deepLink: "/rewards", notificationId: `redemption_claim_${user.uid}_${id}` });
    return Response.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
