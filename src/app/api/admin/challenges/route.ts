import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";
import type { Task } from "@/lib/server/challenges";
import {
  readJson, str, oneOf, isoDate, httpsUrl, int, bad,
  CHALLENGE_STATUSES, VERIFICATIONS,
} from "@/lib/validate";
import { notifyAllUsers } from "@/lib/server/notifications";

export const dynamic = "force-dynamic";

async function log(uid: string, action: string, targetId: string) {
  await adminDb().collection("adminLogs").add({
    actorUid: uid, action, targetType: "challenge", targetId,
    createdAt: new Date().toISOString(),
  });
}

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const snap = await adminDb().collection("challenges").limit(200).get();
    const items = snap.docs
      .map((d) => {
        const x = d.data();
        return {
          id: d.id,
          title: x.title,
          status: x.status,
          participantCount: x.participantCount ?? 0,
          participantLimit: x.participantLimit ?? 0,
          taskCount: (x.tasks ?? []).length,
          rewardId: x.rewardId ?? null,
          createdAt: x.createdAt ?? "",
        };
      })
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return Response.json({ items });
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const db = adminDb();
    const b = await readJson(req);

    const rawTasks = b.tasks;
    if (!Array.isArray(rawTasks) || rawTasks.length < 1 || rawTasks.length > 10) {
      bad("Challenge harus punya 1 sampai 10 tugas.");
    }

    const tasks: Task[] = [];
    const codes: Record<string, string> = {};
    (rawTasks as unknown[]).forEach((raw, i) => {
      if (!raw || typeof raw !== "object") bad(`Tugas ${i + 1} tidak valid.`);
      const t = raw as Record<string, unknown>;
      const id = `t${i + 1}`;
      const verification = oneOf(t.verification, VERIFICATIONS, `Tugas ${i + 1}: verifikasi`);
      if (verification === "code") {
        codes[id] = str(t.code, 100, `Tugas ${i + 1}: kode`);
      }
      tasks.push({
        id,
        title: str(t.title, 120, `Tugas ${i + 1}: judul`),
        instruction: str(t.instruction, 500, `Tugas ${i + 1}: instruksi`, false),
        verification,
        url: httpsUrl(t.url, `Tugas ${i + 1}: URL`),
        buttonLabel: str(t.buttonLabel, 40, `Tugas ${i + 1}: label tombol`, false) || null,
      });
    });

    const completionRule = oneOf(b.completionRule ?? "all", ["all", "min"] as const, "Aturan selesai");
    const minTasks = completionRule === "min" ? int(b.minTasks, 1, tasks.length, "Minimal tugas") : null;

    const startAt = isoDate(b.startAt, "Waktu mulai");
    const endAt = isoDate(b.endAt, "Waktu selesai");
    if (startAt && endAt && endAt < startAt) bad("Waktu selesai harus setelah waktu mulai.");

    const limitRaw = b.participantLimit;
    const participantLimit =
      limitRaw === undefined || limitRaw === null || limitRaw === ""
        ? 0
        : int(limitRaw, 0, 1000000, "Batas peserta");

    const rewardId = str(b.rewardId, 100, "Hadiah", false);
    if (rewardId) {
      if (rewardId.includes("/")) bad("Hadiah tidak valid.");
      if (!(await db.collection("rewardSecrets").doc(rewardId).get()).exists) bad("Hadiah tidak ditemukan.");
    }

    const now = new Date().toISOString();
    const ref = db.collection("challenges").doc();
    const batch = db.batch();
    batch.set(ref, {
      title: str(b.title, 120, "Judul"),
      description: str(b.description, 2000, "Deskripsi", false),
      status: oneOf(b.status, CHALLENGE_STATUSES, "Status"),
      startAt,
      endAt,
      participantLimit,
      participantCount: 0,
      completionRule,
      minTasks,
      rewardId: rewardId || null,
      rewardLabel: str(b.rewardLabel, 100, "Label hadiah", false),
      tasks,
      revision: 1,
      createdBy: admin.uid,
      createdAt: now,
      updatedAt: now,
    });
    // Kode jawaban disimpan terpisah (server-only), tidak pernah ikut ke dokumen publik.
    if (Object.keys(codes).length > 0) {
      batch.set(db.collection("challengeSecrets").doc(ref.id), { codes });
    }
    await batch.commit();
    await log(admin.uid, "challenge.create", ref.id);
    if (b.status === "active") await notifyAllUsers({ title: "Challenge baru tersedia", body: `Challenge baru "${String(b.title)}" sudah dapat diikuti.`, category: "new_challenges", deepLink: `/challenges/${ref.id}` });
    return Response.json({ id: ref.id });
  } catch (e) {
    return handleError(e);
  }
}

// Ubah status: { id, status }
export async function PATCH(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const b = await readJson(req);
    const id = str(b.id, 100, "id");
    if (id.includes("/")) bad("id tidak valid.");
    const status = oneOf(b.status, CHALLENGE_STATUSES, "Status");
    const ref = adminDb().collection("challenges").doc(id);
    if (!(await ref.get()).exists) bad("Challenge tidak ditemukan.");
    const previous = (await ref.get()).data()?.status;
    await ref.update({ status, updatedAt: new Date().toISOString() });
    await log(admin.uid, `challenge.status:${status}`, id);
    if (status === "active" && previous !== "active") await notifyAllUsers({ title: "Challenge baru tersedia", body: "Challenge kini aktif dan sudah dapat diikuti.", category: "new_challenges", deepLink: `/challenges/${id}` });
    return Response.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}

export async function DELETE(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const db = adminDb();
    const id = new URL(req.url).searchParams.get("id") ?? "";
    if (!id || id.includes("/")) bad("id tidak valid.");
    const ref = db.collection("challenges").doc(id);
    const snap = await ref.get();
    if (!snap.exists) bad("Challenge tidak ditemukan.");
    if ((snap.data()?.participantCount ?? 0) > 0) {
      bad("Sudah ada peserta. Ubah statusnya menjadi archived saja.");
    }
    await ref.delete();
    await db.collection("challengeSecrets").doc(id).delete();
    await log(admin.uid, "challenge.delete", id);
    return Response.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
