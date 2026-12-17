import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";
import {
  inWindow, isComplete, failIf,
  type Task, type TaskState, type TxResult,
} from "@/lib/server/challenges";
import { readJson } from "@/lib/validate";
import { notifyUser, notifyAdmins } from "@/lib/server/notifications";

export const dynamic = "force-dynamic";

const MAX_CODE_ATTEMPTS = 10;
const norm = (s: string) => s.trim().toLowerCase();

export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string; taskId: string }> }
) {
  try {
    const user = await requireUser(req);
    const { id, taskId } = await ctx.params;
    if (!id || id.includes("/") || !taskId || taskId.includes("/")) {
      return new Response("Not found", { status: 404 });
    }

    const body = await readJson(req).catch(() => ({} as Record<string, unknown>));
    const answer = typeof body.answer === "string" ? body.answer.trim() : "";
    if (answer.length > 500) return new Response("Jawaban maksimal 500 karakter.", { status: 400 });

    const db = adminDb();

    const res = await db.runTransaction(async (tx): Promise<TxResult> => {
      const chRef = db.collection("challenges").doc(id);
      const progRef = db.collection("challengeProgress").doc(`${user.uid}_${id}`);
      const secRef = db.collection("challengeSecrets").doc(id);
      const [ch, pr, sec] = await Promise.all([tx.get(chRef), tx.get(progRef), tx.get(secRef)]);

      if (!ch.exists) return { error: "Challenge tidak ditemukan.", code: 404 };
      if (!pr.exists) return { error: "Ikuti challenge ini terlebih dahulu.", code: 403 };

      const c = ch.data()!;
      if (c.status !== "active" || !inWindow(c)) {
        return { error: "Challenge sedang tidak aktif.", code: 400 };
      }
      const task = ((c.tasks ?? []) as Task[]).find((t) => t.id === taskId);
      if (!task) return { error: "Tugas tidak ditemukan.", code: 404 };

      const p = pr.data()!;
      if (p.overallStatus === "claimed") return { error: "Hadiah sudah diklaim.", code: 400 };

      const states = (p.tasks ?? {}) as Record<string, TaskState>;
      const cur = states[taskId];
      if (cur?.status === "done") return { ok: true, status: "done" };
      if (cur?.status === "submitted") return { error: "Tugas ini sedang menunggu review.", code: 409 };

      const now = new Date().toISOString();
      let newState: TaskState;

      if (task.verification === "honor") {
        // Pernyataan pengguna, TIDAK diverifikasi otomatis.
        newState = { status: "done", updatedAt: now };
      } else if (task.verification === "code") {
        if (!answer) return { error: "Kode wajib diisi.", code: 400 };
        const attempts = cur?.attempts ?? 0;
        if (attempts >= MAX_CODE_ATTEMPTS) {
          return { error: "Terlalu banyak percobaan. Hubungi admin.", code: 429 };
        }
        const expected = sec.data()?.codes?.[taskId] as string | undefined;
        if (!expected) return { error: "Kode belum dikonfigurasi. Hubungi admin.", code: 500 };
        if (norm(answer) !== norm(expected)) {
          tx.update(progRef, {
            [`tasks.${taskId}`]: {
              status: "rejected",
              reason: "Kode salah.",
              attempts: attempts + 1,
              updatedAt: now,
            },
            updatedAt: now,
          });
          return { error: "Kode salah.", code: 400 };
        }
        newState = { status: "done", attempts: attempts + 1, updatedAt: now };
      } else {
        // manual: kirim bukti teks untuk direview admin
        if (!answer) return { error: "Bukti wajib diisi.", code: 400 };
        tx.set(db.collection("challengeSubmissions").doc(), {
          userId: user.uid,
          userEmail: user.email ?? null,
          challengeId: id,
          challengeTitle: c.title,
          taskId,
          taskTitle: task.title,
          answer,
          status: "pending",
          createdAt: now,
        });
        newState = { status: "submitted", answer, updatedAt: now };
      }

      const merged = { ...states, [taskId]: newState };
      const complete = isComplete(c as never, merged);
      tx.update(progRef, {
        [`tasks.${taskId}`]: newState,
        overallStatus: complete ? "completed" : "in_progress",
        updatedAt: now,
      });
      return { ok: true, status: newState.status, completed: complete };
    });

    failIf(res);
    if (res.status === "done") await notifyUser({ userId: user.uid, title: "Progres Challenge diperbarui", body: res.completed ? "Semua persyaratan challenge selesai. Hadiah sudah dapat diklaim." : "Satu tugas challenge berhasil diselesaikan.", category: "new_challenges", deepLink: `/challenges/${id}`, notificationId: `challenge_progress_${user.uid}_${id}_${taskId}` });
    if (res.status === "submitted") await notifyAdmins({ title: "Bukti Challenge baru", body: `Member mengirim bukti untuk challenge ${id}.`, category: "new_challenges", deepLink: "/dashboard/submissions" });
    return Response.json({ ok: true, status: res.status, completed: res.completed ?? false });
  } catch (e) {
    return handleError(e);
  }
}
