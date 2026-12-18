import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";

export const dynamic = "force-dynamic";
export async function GET(req: Request, context: { params: Promise<{ username: string }> }) {
  try {
    const user = await requireUser(req), { username } = await context.params, db = adminDb();
    const usernameSnap = await db.collection("communityUsernames").doc(username.toLowerCase()).get();
    if (!usernameSnap.exists) return new Response("Profil tidak ditemukan.", { status: 404 });
    const uid = String(usernameSnap.data()?.uid ?? "");
    const profileSnap = await db.collection("communityProfiles").doc(uid).get(), profile = profileSnap.data() ?? {};
    const own = uid === user.uid;
    const followRef = db.collection("communityFollows").doc(user.uid + "_" + uid);
    const [followSnap, followersSnap, followingSnap, postsCountSnap] = await Promise.all([
      followRef.get(),
      db.collection("communityFollows").where("followingUid", "==", uid).where("status", "==", "active").count().get(),
      db.collection("communityFollows").where("followerUid", "==", uid).where("status", "==", "active").count().get(),
      db.collection("communityPosts").where("authorUid", "==", uid).where("status", "==", "active").count().get(),
    ]);
    const followStatus = followSnap.exists ? String(followSnap.data()?.status ?? "active") : "none";
    const allowed = own || profile.visibility !== "private" || followStatus === "active";
    if (!allowed) return Response.json({ profile: { uid, nickname: profile.nickname ?? "Member", username: profile.username ?? username, bio: profile.bio ?? "", visibility: "private" }, own, followStatus, followers: followersSnap.data().count, following: followingSnap.data().count, postsCount: postsCountSnap.data().count, locked: true, posts: [] });
    const postsSnap = await db.collection("communityPosts").where("authorUid", "==", uid).where("status", "==", "active").orderBy("createdAt", "desc").limit(30).get();
    const posts = postsSnap.docs.map(d => { const p=d.data(); return { id:d.id, body:p.body, type:p.type, createdAt:p.createdAt, likeCount:p.likeCount??0, commentCount:p.commentCount??0, imageKeys:Array.isArray(p.imageKeys)?p.imageKeys.slice(0,3):[] }; });
    return Response.json({ profile: { uid, nickname: profile.nickname ?? "Member", username: profile.username ?? username, bio: profile.bio ?? "", visibility: profile.visibility ?? "public" }, own, followStatus, followers: followersSnap.data().count, following: followingSnap.data().count, postsCount: postsCountSnap.data().count, locked: false, posts });
  } catch (e) { return handleError(e); }
}
