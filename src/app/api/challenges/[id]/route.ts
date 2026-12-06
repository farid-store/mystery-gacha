import { adminDb } from "@/lib/firebase/admin";
import { handleError } from "@/lib/auth/server";
import { optionalUser, publicChallenge, type TaskState } from "@/lib/server/challenges";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    if (!id || id.includes("/")) return new Response("Not found", { status: 404 });

    const db = adminDb();
    const snap = await db.collection("challenges").doc(id).get();
    if (!snap.exists || !["active", "paused", "ended"].includes(snap.data()?.status)) {
      return new Response("Challenge tidak ditemukan.", { status: 404 });
    }
    const challenge = publicChallenge(id, snap.data()!);

    const user = await optionalUser(req);
    let progress: {
      overallStatus: string;
      tasks: Record<string, { status: string; reason?: string }>;
    } | null = null;
    let claim: Record<string, unknown> | null = null;

    if (user) {
      const [pr, cl] = await Promise.all([
        db.collection("challengeProgress").doc(`${user.uid}_${id}`).get(),
        db.collection("challengeClaims").doc(`${user.uid}_${id}`).get(),
      ]);
      if (pr.exists) {
        const p = pr.data()!;
        const states = (p.tasks ?? {}) as Record<string, TaskState>;
        const tasks: Record<string, { status: string; reason?: string }> = {};
        for (const [k, v] of Object.entries(states)) {
          tasks[k] = { status: v.status, ...(v.reason ? { reason: v.reason } : {}) };
        }
        progress = { overallStatus: p.overallStatus as string, tasks };
      }
      // Isi hadiah hanya dikirim ke pemilik klaim.
      if (cl.exists) {
        const c = cl.data()!;
        claim = {
          claimedAt: c.claimedAt,
          rewardTitle: c.rewardTitle ?? "",
          rewardType: c.rewardType ?? null,
          payload: c.payload ?? null,
          instructions: c.instructions ?? "",
        };
      }
    }

    return Response.json({ challenge, progress, claim });
  } catch (e) {
    return handleError(e);
  }
}
