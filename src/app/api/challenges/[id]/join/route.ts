import { adminDb } from "@/lib/firebase/admin";
import { FieldValue } from "firebase-admin/firestore";
import { requireUser, handleError } from "@/lib/auth/server";
import { inWindow, failIf, type TxResult } from "@/lib/server/challenges";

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
      const [ch, pr] = await Promise.all([tx.get(chRef), tx.get(progRef)]);

      if (!ch.exists) return { error: "Challenge tidak ditemukan.", code: 404 };
      if (pr.exists) return { ok: true, already: true }; // idempotent

      const c = ch.data()!;
      if (c.status !== "active") return { error: "Challenge sedang tidak aktif.", code: 400 };
      if (!inWindow(c)) return { error: "Di luar periode challenge.", code: 400 };
      if ((c.participantLimit ?? 0) > 0 && (c.participantCount ?? 0) >= c.participantLimit) {
        return { error: "Kuota peserta sudah penuh.", code: 409 };
      }

      const now = new Date().toISOString();
      tx.set(progRef, {
        userId: user.uid,
        challengeId: id,
        revisionAccepted: c.revision ?? 1,
        tasks: {},
        overallStatus: "in_progress",
        startedAt: now,
        updatedAt: now,
      });
      tx.update(chRef, { participantCount: FieldValue.increment(1) });
      return { ok: true };
    });

    failIf(res);
    return Response.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
