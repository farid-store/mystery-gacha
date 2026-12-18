import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request, context: { params: Promise<{ username: string }> }) {
  try {
    const user = await requireUser(req);
    const { username: rawUsername } = await context.params;
    const username = decodeURIComponent(rawUsername).trim().toLowerCase();
    const db = adminDb();

    // Resolve through the username index first, then fall back to the profile
    // collection for older accounts created before the index was populated.
    const usernameSnap = await db.collection("communityUsernames").doc(username).get();
    let uid = String(usernameSnap.data()?.uid ?? "");
    if (!usernameSnap.exists || !uid) {
      const legacy = await db.collection("communityProfiles").where("username", "==", username).limit(1).get();
      if (!legacy.empty) {
        uid = String(legacy.docs[0].id);
        await db.collection("communityUsernames").doc(username).set({ uid, updatedAt: new Date().toISOString() }, { merge: true });
      } else {
        // Search results can link by UID for older accounts with no username.
        const byUid = await db.collection("communityProfiles").doc(rawUsername).get();
        if (!byUid.exists) return new Response("Profil tidak ditemukan.", { status: 404 });
        uid = byUid.id;
      }
    }

    const profileSnap = await db.collection("communityProfiles").doc(uid).get();
    const profile = profileSnap.data() ?? {};
    const own = uid === user.uid;
    const followRef = db.collection("communityFollows").doc(user.uid + "_" + uid);
    const [followSnap, followersSnap, followingSnap, postsSnap] = await Promise.all([
      followRef.get(),
      db.collection("communityFollows").where("followingUid", "==", uid).get(),
      db.collection("communityFollows").where("followerUid", "==", uid).get(),
      db.collection("communityPosts").where("authorUid", "==", uid).get(),
    ]);
    const followers = followersSnap.docs.filter(d => d.data().status === "active").length;
    const following = followingSnap.docs.filter(d => d.data().status === "active").length;
    const activePosts = postsSnap.docs
      .filter(d => d.data().status === "active")
      .sort((a, b) => String(b.data().createdAt ?? "").localeCompare(String(a.data().createdAt ?? "")));
    const followStatus = followSnap.exists ? String(followSnap.data()?.status ?? "active") : "none";
    const allowed = own || profile.visibility !== "private" || followStatus === "active";
    const baseProfile = {
      uid,
      nickname: profile.nickname ?? "Member",
      username: profile.username ?? username,
      bio: profile.bio ?? "",
      visibility: profile.visibility ?? "public",
    };
    if (!allowed) {
      return Response.json({ profile: { ...baseProfile, visibility: "private" }, own, followStatus, followers, following, postsCount: activePosts.length, locked: true, posts: [] });
    }
    const posts = await Promise.all(activePosts.slice(0, 30).map(async d => {
      const p = d.data();
      const [like, comments] = await Promise.all([
        d.ref.collection("likes").doc(user.uid).get(),
        d.ref.collection("comments").orderBy("createdAt", "desc").limit(3).get(),
      ]);
      return { id:d.id, body:p.body??"", type:p.type??"post", createdAt:p.createdAt, likeCount:p.likeCount??0, commentCount:p.commentCount??0, liked:like.exists,
        imageKeys:Array.isArray(p.imageKeys)?p.imageKeys.slice(0,3):[],
        comments:comments.docs.filter(c=>c.data().moderationStatus!=="hidden").reverse().map(c=>({id:c.id,body:c.data().body??"",nickname:c.data().nickname??"Member"})) };
    }));
    return Response.json({ profile: baseProfile, own, followStatus, followers, following, postsCount: activePosts.length, locked: false, posts });
  } catch (e) {
    return handleError(e);
  }
}
