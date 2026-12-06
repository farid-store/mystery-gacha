import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";
import { readJson, str, oneOf, internalLink, bad, NOTIF_CATEGORIES } from "@/lib/validate";

export const dynamic = "force-dynamic";

async function log(uid: string, action: string, targetId: string) {
  await adminDb().collection("adminLogs").add({
    actorUid: uid,
    action,
    targetType: "notification",
    targetId,
    createdAt: new Date().toISOString(),
  });
}

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const snap = await adminDb()
      .collection("notifications")
      .where("audience", "==", "all")
      .limit(200)
      .get();
    const items = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) =>
        String((b as { createdAt?: string }).createdAt ?? "").localeCompare(
          String((a as { createdAt?: string }).createdAt ?? "")
        )
      );
    return Response.json({ items });
  } catch (e) {
    return handleError(e);
  }
}

// Kirim ke inbox semua pengguna (belum push; push di Phase 3)
export async function POST(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const b = await readJson(req);
    const data = {
      audience: "all",
      userId: null,
      title: str(b.title, 100, "Judul"),
      body: str(b.body, 500, "Isi"),
      category: oneOf(b.category, NOTIF_CATEGORIES, "Kategori"),
      deepLink: internalLink(b.deepLink, "Deep link"),
      createdBy: admin.uid,
      createdAt: new Date().toISOString(),
    };
    const ref = await adminDb().collection("notifications").add(data);
    await log(admin.uid, "notification.create", ref.id);
    return Response.json({ id: ref.id });
  } catch (e) {
    return handleError(e);
  }
}

export async function DELETE(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const id = new URL(req.url).searchParams.get("id") ?? "";
    if (!id || id.includes("/")) bad("id tidak valid.");
    const ref = adminDb().collection("notifications").doc(id);
    const snap = await ref.get();
    if (!snap.exists || snap.data()?.audience !== "all") bad("Notifikasi tidak ditemukan.");
    await ref.delete();
    await log(admin.uid, "notification.delete", id);
    return Response.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
