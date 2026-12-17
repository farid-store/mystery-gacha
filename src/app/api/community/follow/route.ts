import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";
import { readJson, str } from "@/lib/validate";
import { notifyUser } from "@/lib/server/notifications";

export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  try {
    const user = await requireUser(req), body = await readJson(req), targetUid = str(body.uid, 128, "Akun tujuan");
    if (targetUid === user.uid) return new Response("Tidak dapat mengikuti akun sendiri.", { status: 400 });
    const db = adminDb(), profile = (await db.collection("communityProfiles").doc(targetUid).get()).data();
    if (!profile) return new Response("Profil tidak ditemukan.", { status: 404 });
    const ref = db.collection("communityFollows").doc(user.uid + "_" + targetUid);
    const now = new Date().toISOString(), status = profile.visibility === "private" ? "pending" : "active";
    const created = await db.runTransaction(async tx => {
      const existing = await tx.get(ref);
      if (existing.exists) return false;
      tx.create(ref, { followerUid: user.uid, followingUid: targetUid, status, createdAt: now });
      return true;
    });
    if (created) await notifyUser({ userId: targetUid, title: status === "pending" ? "Permintaan mengikuti" : "Follower baru", body: status === "pending" ? "Seseorang meminta mengikuti profil private Anda." : "Seseorang mulai mengikuti profil Anda.", category: "community", preferenceKey: "notifyFollows", deepLink: "/community" });
    return Response.json({ ok: true, status, alreadyFollowing: !created });
  } catch (e) { return handleError(e); }
}
export async function DELETE(req: Request) {
  try {
    const user = await requireUser(req), body = await readJson(req), targetUid = str(body.uid, 128, "Akun tujuan");
    await adminDb().collection("communityFollows").doc(user.uid + "_" + targetUid).delete();
    return Response.json({ ok: true });
  } catch (e) { return handleError(e); }
}
