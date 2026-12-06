import { adminDb } from "@/lib/firebase/admin";
import { FieldValue } from "firebase-admin/firestore";
import { requireUser, handleError } from "@/lib/auth/server";
import { isComplete, failIf, type TaskState, type TxResult } from "@/lib/server/challenges";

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
      const [ch, pr, cl] = await Promise.all([tx.get(chRef), tx.get(progRef), tx.get(claimRef)]);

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

      if (c.rewardId) {
        const rRef = db.collection("rewardSecrets").doc(c.rewardId as string);
        const r = await tx.get(rRef); // semua read sebelum write
        if (!r.exists) return { error: "Hadiah tidak tersedia. Hubungi admin.", code: 500 };
        const rd = r.data()!;
        if ((rd.claimed ?? 0) >= (rd.stock ?? 0)) {
          return { error: "Stok hadiah sudah habis.", code: 409 };
        }
        tx.update(rRef, { claimed: FieldValue.increment(1) });
        claim.rewardType = rd.type;
        claim.payload = rd.payload;
        claim.instructions = rd.instructions ?? "";
      }

      tx.set(claimRef, claim);
      tx.update(progRef, { overallStatus: "claimed", updatedAt: now });
      return { ok: true };
    });

    failIf(res);
    return Response.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
