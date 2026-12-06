import { adminDb } from "@/lib/firebase/admin";
import { handleError } from "@/lib/auth/server";
import { optionalUser, publicChallenge, type TaskState } from "@/lib/server/challenges";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const db = adminDb();
    const user = await optionalUser(req);

    const snap = await db
      .collection("challenges")
      .where("status", "in", ["active", "paused", "ended"])
      .limit(100)
      .get();

    const progress = new Map<string, { overallStatus: string; done: number }>();
    if (user) {
      const ps = await db.collection("challengeProgress").where("userId", "==", user.uid).limit(200).get();
      for (const d of ps.docs) {
        const x = d.data();
        const states = (x.tasks ?? {}) as Record<string, TaskState>;
        progress.set(x.challengeId as string, {
          overallStatus: x.overallStatus as string,
          done: Object.values(states).filter((s) => s.status === "done").length,
        });
      }
    }

    const items = snap.docs
      .map((d) => {
        const c = publicChallenge(d.id, d.data());
        return { ...c, progress: progress.get(d.id) ?? null };
      })
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

    return Response.json({ items });
  } catch (e) {
    return handleError(e);
  }
}
