import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";
import { readJson, str, oneOf } from "@/lib/validate";
import { notifyUser } from "@/lib/server/notifications";

export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  try {
    const user = await requireUser(req), db = adminDb();
    const snap = await db.collection("communityFollows").where("followingUid", "==", user.uid).where("status", "==", "pending").orderBy("createdAt", "desc").limit(50).get();
    const requests = await Promise.all(snap.docs.map(async d => {
      const data = d.data(), profile = (await db.collection("communityProfiles").doc(String(data.followerUid)).get()).data() ?? {};
      return { id: d.id, uid: data.followerUid, nickname: profile.nickname ?? "Member", username: profile.username ?? "", bio: profile.bio ?? "", createdAt: data.createdAt };
    }));
    return Response.json({ requests });
  } catch (e) { return handleError(e); }
}
export async function POST(req: Request) {
  try {
    const user = await requireUser(req), body = await readJson(req);
    const followerUid = str(body.uid, 128, "Akun pengikut");
    const action = oneOf(body.action, ["approve", "reject"] as const, "Tindakan");
    const db = adminDb(), ref = db.collection("communityFollows").doc(followerUid + "_" + user.uid);
    const changed = await db.runTransaction(async tx => {
      const snap = await tx.get(ref);
      if (!snap.exists || snap.data()?.followingUid !== user.uid || snap.data()?.status !== "pending") return false;
      if (action === "approve") tx.update(ref, { status: "active", approvedAt: new Date().toISOString() });
      else tx.delete(ref);
      return true;
    });
    if (changed && action === "approve") await notifyUser({ userId: followerUid, title: "Permintaan follow diterima", body: "Profil private yang Anda ikuti telah menyetujui permintaan Anda.", category: "community", preferenceKey: "notifyFollows", deepLink: "/community" });
    return Response.json({ ok: true, changed });
  } catch (e) { return handleError(e); }
}
