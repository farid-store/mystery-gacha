import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";
import { readJson, str, oneOf } from "@/lib/validate";

export const dynamic = "force-dynamic";
const defaults = { nickname: "", username: "", bio: "", visibility: "public", dmPolicy: "followers", notifyLikes: true, notifyComments: true, notifyFollows: true, notifyMentions: true };

export async function GET(req: Request) {
  try {
    const user = await requireUser(req), db = adminDb();
    const [snap, postsSnap] = await Promise.all([
      db.collection("communityProfiles").doc(user.uid).get(),
      db.collection("communityPosts").where("authorUid", "==", user.uid).get(),
    ]);
    const data = snap.data() ?? {};
    const posts = postsSnap.docs.filter(d => d.data().status === "active")
      .sort((a, b) => String(b.data().createdAt ?? "").localeCompare(String(a.data().createdAt ?? "")));
    const profilePosts = await Promise.all(posts.slice(0, 50).map(async d => {
      const p = d.data();
      const [like, comments] = await Promise.all([
        d.ref.collection("likes").doc(user.uid).get(),
        d.ref.collection("comments").orderBy("createdAt", "desc").limit(3).get(),
      ]);
      return { id:d.id, body:p.body??"", type:p.type??"post", createdAt:p.createdAt, likeCount:p.likeCount??0, commentCount:p.commentCount??0, liked:like.exists,
        imageKeys:Array.isArray(p.imageKeys)?p.imageKeys.slice(0,3):[],
        comments:comments.docs.filter(c=>c.data().moderationStatus!=="hidden").reverse().map(c=>({id:c.id,body:c.data().body??"",nickname:c.data().nickname??"Member"})) };
    }));
    return Response.json({
      profile: { ...defaults, ...data, uid: user.uid, nickname: data.nickname || user.name || user.email?.split("@")[0] || "Member" },
      postsCount: posts.length, posts: profilePosts,
    });
  } catch (e) { return handleError(e); }
}

export async function PUT(req: Request) {
  try {
    const user = await requireUser(req);
    const body = await readJson(req);
    const nickname = str(body.nickname, 32, "Nickname");
    const username = str(body.username, 24, "Username").toLowerCase();
    if (!/^[a-z0-9_]{3,24}$/.test(username)) return new Response("Username harus 3–24 karakter, hanya huruf kecil, angka, dan underscore.", { status: 400 });
    const bio = str(body.bio ?? "", 180, "Bio", false);
    const visibility = oneOf(body.visibility, ["public", "private"] as const, "Privasi profil");
    const dmPolicy = oneOf(body.dmPolicy, ["everyone", "followers", "following", "none"] as const, "Izin pesan");
    const db = adminDb(), profileRef = db.collection("communityProfiles").doc(user.uid);
    await db.runTransaction(async tx => {
      const current = await tx.get(profileRef);
      const oldUsername = current.data()?.username;
      const usernameRef = db.collection("communityUsernames").doc(username);
      const usernameSnap = await tx.get(usernameRef);
      if (usernameSnap.exists && usernameSnap.data()?.uid !== user.uid) throw new Response("Username sudah digunakan.", { status: 409 });
      if (oldUsername && oldUsername !== username) {
        const oldRef = db.collection("communityUsernames").doc(String(oldUsername));
        const oldSnap = await tx.get(oldRef);
        if (oldSnap.data()?.uid === user.uid) tx.delete(oldRef);
      }
      tx.set(usernameRef, { uid: user.uid, updatedAt: new Date().toISOString() });
      tx.set(profileRef, {
        uid: user.uid, nickname, username, bio, visibility, dmPolicy,
        notifyLikes: body.notifyLikes !== false, notifyComments: body.notifyComments !== false,
        notifyFollows: body.notifyFollows !== false, notifyMentions: body.notifyMentions !== false,
        updatedAt: new Date().toISOString(),
      }, { merge: true });
    });
    return Response.json({ ok: true });
  } catch (e) { return handleError(e); }
}
