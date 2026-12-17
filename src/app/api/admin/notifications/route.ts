import { adminDb } from "@/lib/firebase/admin";
import { getMessaging } from "firebase-admin/messaging";
import { FieldValue } from "firebase-admin/firestore";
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

// Simpan ke inbox dan kirim browser push jika diminta.
export async function POST(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const b = await readJson(req);
    const settingsSnap = await adminDb().collection("notificationSettings").doc("global").get();
    const settings = settingsSnap.data();
    const enabled = settings?.categories?.[String(b.category)] !== false;
    if (!enabled) bad("Kategori notifikasi sedang dinonaktifkan admin.");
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
    let sentCount = 0;
    let failedCount = 0;
    if (b.sendPush === true) {
      let cursor: FirebaseFirestore.QueryDocumentSnapshot | undefined;
      while (true) {
        let query = adminDb().collection("users").where("pushEnabled", "==", true).orderBy("__name__").limit(500);
        if (cursor) query = query.startAfter(cursor);
        const users = await query.get();
        if (users.empty) break;
        cursor = users.docs[users.docs.length - 1];
        const tokens = [...new Set(users.docs.flatMap(d => Array.isArray(d.data().fcmTokens) ? d.data().fcmTokens.filter((t: unknown): t is string => typeof t === "string" && !!t.trim()) : []))];
        for (let i = 0; i < tokens.length; i += 500) {
          const batch = tokens.slice(i, i + 500);
          const result = await getMessaging().sendEachForMulticast({
            tokens: batch,
            data: { title: data.title, body: data.body, url: data.deepLink || "/notifications", tag: `admin-notif-${ref.id}` },
            webpush: {
              headers: { Urgency: "high" },
              notification: {
                title: data.title,
                body: data.body,
                icon: "/icons/icon-192.png",
                badge: "/icons/icon-192.png",
                tag: `admin-notif-${ref.id}`,
              },
              fcmOptions: { link: data.deepLink || "/notifications" },
            },
          });
          sentCount += result.successCount;
          failedCount += result.failureCount;
          const dead = result.responses.flatMap((r, idx) => !r.success && ["messaging/registration-token-not-registered", "messaging/invalid-registration-token"].includes(r.error?.code ?? "") ? [batch[idx]] : []);
          if (dead.length) await Promise.all(users.docs.map(d => adminDb().collection("users").doc(d.id).set({ fcmTokens: FieldValue.arrayRemove(...dead) }, { merge: true })));
        }
        if (users.size < 500) break;
      }
    }
    await log(admin.uid, "notification.create", ref.id);
    return Response.json({ id: ref.id, sentCount, failedCount });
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
