import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireUser(req), url = new URL(req.url);
    const uid = url.searchParams.get("uid") || user.uid;
    const type = url.searchParams.get("type") || "followers";
    if (!["followers", "following"].includes(type) || uid.includes("/")) return new Response("Parameter tidak valid.", { status: 400 });
    const db = adminDb(), profile = (await db.collection("communityProfiles").doc(uid).get()).data();
    if (!profile) return new Response("Profil tidak ditemukan.", { status: 404 });
    if (uid !== user.uid && profile.visibility === "private") {
      const follow = await db.collection("communityFollows").doc(user.uid + "_" + uid).get();
      if (follow.data()?.status !== "active") return new Response("Daftar koneksi profil private hanya terlihat oleh pemilik dan follower yang disetujui.", { status: 403 });
    }
    const field = type === "followers" ? "followingUid" : "followerUid";
    const snap = await db.collection("communityFollows").where(field, "==", uid).where("status", "==", "active").orderBy("createdAt", "desc").limit(100).get();
    const items = await Promise.all(snap.docs.map(async d => {
      const x = d.data(), otherUid = type === "followers" ? String(x.followerUid) : String(x.followingUid);
      const p = (await db.collection("communityProfiles").doc(otherUid).get()).data() ?? {};
      const relation = await db.collection("communityFollows").doc(user.uid + "_" + otherUid).get();
      return { uid: otherUid, nickname: p.nickname ?? "Member", username: p.username ?? "", bio: p.bio ?? "", followStatus: relation.data()?.status ?? "none" };
    }));
    return Response.json({ items, type, profile: { nickname: profile.nickname ?? "Member", username: profile.username ?? "" } });
  } catch (e) { return handleError(e); }
}
