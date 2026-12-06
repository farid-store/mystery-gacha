import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";
import { isComplete, failIf, type TaskState, type TxResult } from "@/lib/server/challenges";
import { readJson, str, oneOf, bad } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const snap = await adminDb()
      .collection("challengeSubmissions")
      .where("status", "==", "pending")
      .limit(100)
      .get();
    const items = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) =>
        String((a as { createdAt?: string }).createdAt ?? "").localeCompare(
          String((b as { createdAt?: string }).createdAt ?? "")
        )
      );
    return Response.json({ items });
  } catch (e) {
    return handleError(e);
  }
}

// { id, decision: "approve" | "reject", reason? }
export async function POST(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const db = adminDb();
    const b = await readJson(req);
    const id = str(b.id, 100, "id");
    if (id.includes("/")) bad("id tidak valid.");
    const decision = oneOf(b.decision, ["approve", "reject"] as const, "Keputusan");
    const reason = str(b.reason, 300, "Alasan", false);

    const res = await db.runTransaction(async (tx): Promise<TxResult> => {
      const subRef = db.collection("challengeSubmissions").doc(id);
      const sub = await tx.get(subRef);
      if (!sub.exists) return { error: "Submission tidak ditemukan.", code: 404 };
      const s = sub.data()!;
      if (s.status !== "pending") return { error: "Submission sudah direview.", code: 409 };

      const progRef = db.collection("challengeProgress").doc(`${s.userId}_${s.challengeId}`);
      const chRef = db.collection("challenges").doc(s.challengeId);
      const [pr, ch] = await Promise.all([tx.get(progRef), tx.get(chRef)]);
      const now = new Date().toISOString();

      tx.update(subRef, {
        status: decision === "approve" ? "approved" : "rejected",
        reviewedBy: admin.uid,
        reviewedAt: now,
        reviewReason: reason,
      });

      if (pr.exists && ch.exists) {
        const p = pr.data()!;
        const states = (p.tasks ?? {}) as Record<string, TaskState>;
        if (states[s.taskId]?.status === "submitted") {
          const newState: TaskState =
            decision === "approve"
              ? { status: "done", answer: s.answer, updatedAt: now }
              : { status: "rejected", answer: s.answer, reason: reason || "Bukti ditolak.", updatedAt: now };
          const merged = { ...states, [s.taskId]: newState };
          let overall = p.overallStatus as string;
          if (overall !== "claimed") {
            overall = isComplete(ch.data() as never, merged) ? "completed" : "in_progress";
          }
          tx.update(progRef, {
            [`tasks.${s.taskId}`]: newState,
            overallStatus: overall,
            updatedAt: now,
          });
        }
      }

      // Kabari pengguna lewat inbox
      tx.set(db.collection("notifications").doc(), {
        audience: "user",
        userId: s.userId,
        category: "reward_updates",
        title: decision === "approve" ? "Bukti disetujui" : "Bukti ditolak",
        body:
          decision === "approve"
            ? `Tugas "${s.taskTitle}" pada "${s.challengeTitle}" disetujui.`
            : `Tugas "${s.taskTitle}" pada "${s.challengeTitle}" ditolak.${reason ? " Alasan: " + reason : ""}`,
        deepLink: `/challenges/${s.challengeId}`,
        createdAt: now,
      });

      return { ok: true };
    });

    failIf(res);

    await db.collection("adminLogs").add({
      actorUid: admin.uid,
      action: `submission.${decision}`,
      targetType: "submission",
      targetId: id,
      createdAt: new Date().toISOString(),
    });
    return Response.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
