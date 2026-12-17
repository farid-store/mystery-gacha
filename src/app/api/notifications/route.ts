import { adminDb } from "@/lib/firebase/admin";
import { requireUser, isSuperAdmin, handleError } from "@/lib/auth/server";
import { readJson, bad } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const db = adminDb();

    const userSnap = await db.collection("users").doc(user.uid).get();
    const userData = userSnap.data() ?? {};
    const canSeeVipSignals =
      userData.level === "vip" || userData.isAdmin === true || isSuperAdmin(user);

    const [broadcast, personal, vipSignals, reads, deleted] = await Promise.all([
      db.collection("notifications").where("audience", "==", "all").limit(100).get(),
      db.collection("notifications").where("userId", "==", user.uid).limit(100).get(),
      db.collection("notifications").where("audience", "==", "vip").limit(100).get(),
      db.collection("notificationReads").where("userId", "==", user.uid).limit(500).get(),
      db.collection("notificationDeletes").where("userId", "==", user.uid).limit(500).get(),
    ]);

    const readSet = new Set(reads.docs.map((d) => d.data().notificationId as string));
    const deletedSet = new Set(deleted.docs.map((d) => d.data().notificationId as string));

    const map = new Map<string, Record<string, unknown>>();
    const visibleDocs = [
      ...broadcast.docs,
      ...personal.docs,
      ...(canSeeVipSignals ? vipSignals.docs : []),
    ];

    for (const d of visibleDocs) {
      if (deletedSet.has(d.id)) continue;
      const x = d.data();
      map.set(d.id, {
        id: d.id,
        title: x.title,
        body: x.body,
        category: x.category,
        deepLink: x.deepLink ?? null,
        createdAt: x.createdAt,
        read: readSet.has(d.id),
      });
    }

    const items = [...map.values()]
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, 100);

    return Response.json({
      items,
      unread: items.filter((i) => !i.read).length,
    });
  } catch (e) {
    return handleError(e);
  }
}

// Tandai dibaca: body { ids: string[] }
export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const body = await readJson(req);
    const ids = body.ids;
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > 100) bad("ids tidak valid.");

    const db = adminDb();
    const batch = db.batch();
    for (const id of ids as unknown[]) {
      if (typeof id !== "string" || !id || id.includes("/")) bad("id tidak valid.");
      batch.set(db.collection("notificationReads").doc(`${user.uid}_${id}`), {
        userId: user.uid,
        notificationId: id,
        readAt: new Date().toISOString(),
      });
    }
    await batch.commit();
    return Response.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}

 
// Hapus hanya dari inbox user yang sedang login; dokumen broadcast/personal asli tetap utuh.
export async function DELETE(req: Request) {
  try {
    const user = await requireUser(req);
    const body = await readJson(req);
    const ids = body.ids;
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > 100) bad("ids tidak valid.");

    const db = adminDb();
    const batch = db.batch();
    for (const id of ids as unknown[]) {
      if (typeof id !== "string" || !id || id.includes("/")) bad("id tidak valid.");
      batch.set(db.collection("notificationDeletes").doc(`${user.uid}_${id}`), {
        userId: user.uid,
        notificationId: id,
        deletedAt: new Date().toISOString(),
      });
    }
    await batch.commit();
    return Response.json({ ok: true, deletedCount: ids.length });
  } catch (e) {
    return handleError(e);
  }
}
