import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";
import { isComplete, failIf, type TaskState, type TxResult } from "@/lib/server/challenges";
import { readReward, applyReward, creditAmount, creditsOf, type RewardRead } from "@/lib/server/rewards";
import { notifyUser } from "@/lib/server/notifications";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser(req);
    const { id } = await ctx.params;
    if (!id || id.includes("/")) return new Response("Not found", { status: 404 });
    const db = adminDb();

    const res = await db.runTransaction(async (tx): Promise<TxResult> => {
      const chRef = db.collection("challenges").doc(id);
      const progRef = db.collection("challengeProgress").doc(`${user.uid}_${id}`);
      // ID klaim deterministik => retry tidak bisa membuat hadiah ganda
      const claimRef = db.collection("challengeClaims").doc(`${user.uid}_${id}`);
      const uRef = db.collection("users").doc(user.uid);
      const [ch, pr, cl, u] = await Promise.all([
        tx.get(chRef), tx.get(progRef), tx.get(claimRef), tx.get(uRef),
      ]);

      if (cl.exists) return { ok: true, already: true };
      if (!ch.exists) return { error: "Challenge tidak ditemukan.", code: 404 };
      if (!pr.exists) return { error: "Anda belum mengikuti challenge ini.", code: 403 };

      const c = ch.data()!;
      if (!["active", "ended"].includes(c.status)) {
        return { error: "Klaim sedang tidak tersedia.", code: 400 };
      }
      const states = (pr.data()!.tasks ?? {}) as Record<string, TaskState>;
      if (!isComplete(c as never, states)) {
        return { error: "Syarat challenge belum terpenuhi.", code: 403 };
      }

      let rd: RewardRead | null = null;
      if (c.rewardId) {
        rd = await readReward(tx, c.rewardId as string); // semua read sebelum write
        if (rd.error) return { error: rd.error, code: rd.code };
      }

      const now = new Date().toISOString();
      const claim: Record<string, unknown> = {
        userId: user.uid,
        challengeId: id,
        rewardId: c.rewardId ?? null,
        rewardTitle: c.rewardLabel || c.title,
        status: "claimed",
        fulfillmentStatus: "delivered",
        claimedAt: now,
      };

      if (rd) {
        applyReward(tx, rd, user.uid, now);
        claim.rewardType = rd.type;
        claim.payload = rd.payload;
        claim.instructions = rd.instructions ?? "";
        if (rd.type === "credits") {
          const n = creditAmount(rd);
          claim.rewardTitle = c.rewardLabel || `+${n} kredit`;
          tx.set(
            uRef,
            { credits: creditsOf(u.data()) + n, updatedAt: now, ...(u.exists ? {} : { createdAt: now }) },
            { merge: true }
          );
        }
      }

      tx.set(claimRef, claim);
      tx.update(progRef, { overallStatus: "claimed", updatedAt: now });
      return { ok: true };
    });

    failIf(res);
    await notifyUser({ userId: user.uid, title: "Hadiah Challenge berhasil diklaim", body: "Hadiah challenge berhasil diklaim dan tersedia di akun Anda.", category: "reward_updates", deepLink: `/challenges/${id}`, notificationId: `challenge_claim_${user.uid}_${id}` });
    return Response.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
