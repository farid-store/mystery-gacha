import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";
import { readJson, str, oneOf } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireUser(req), db = adminDb();
    const snap = await db.collection("communityPosts").orderBy("createdAt", "desc").limit(40).get();
    const items: any[] = [];
    for (const doc of snap.docs) {
      const post = doc.data();
      if (post.status !== "active") continue;
      const profileSnap = await db.collection("communityProfiles").doc(String(post.authorUid)).get();
      const profile = profileSnap.data() ?? {};
      if (profile.visibility === "private" && post.authorUid !== user.uid) { const follow = await db.collection("communityFollows").doc(user.uid + "_" + String(post.authorUid)).get(); if (follow.data()?.status !== "active") continue; }
      const [like, comments] = await Promise.all([
        doc.ref.collection("likes").doc(user.uid).get(),
        doc.ref.collection("comments").orderBy("createdAt", "desc").limit(3).get(),
      ]);
      const visibleComments = comments.docs.filter(c => c.data().moderationStatus !== "hidden");
      const commentItems = await Promise.all(visibleComments.map(async c => {
        const replies = await c.ref.collection("replies").orderBy("createdAt", "asc").limit(5).get();
        return { id: c.id, body: c.data().body, authorUid: c.data().authorUid, nickname: c.data().nickname ?? "Member", createdAt: c.data().createdAt,
          replies: replies.docs.filter(r => r.data().moderationStatus !== "hidden").map(r => ({ id: r.id, body: r.data().body, authorUid: r.data().authorUid, nickname: r.data().nickname ?? "Member", createdAt: r.data().createdAt })) };
      }));
      let sharedPost;
      if (post.sharedPostId) {
        const sourceSnap = await db.collection("communityPosts").doc(String(post.sharedPostId)).get();
        if (sourceSnap.exists && sourceSnap.data()?.status === "active") {
          const source = sourceSnap.data()!;
          const sourceProfile = (await db.collection("communityProfiles").doc(String(source.authorUid)).get()).data() ?? {};
          let sourceAllowed = sourceProfile.visibility !== "private" || source.authorUid === user.uid;
          if (!sourceAllowed) {
            const sourceFollow = await db.collection("communityFollows").doc(user.uid + "_" + String(source.authorUid)).get();
            sourceAllowed = sourceFollow.data()?.status === "active";
          }
          if (sourceAllowed) sharedPost = { id: sourceSnap.id, body: source.body ?? "", type: source.type ?? "post", imageKeys: Array.isArray(source.imageKeys) ? source.imageKeys.slice(0,3) : [], author: { nickname: sourceProfile.nickname ?? source.authorNickname ?? "Member", username: sourceProfile.username ?? "" } };
        }
      }
      items.push({
        id: doc.id, body: post.body, type: post.type, createdAt: post.createdAt, sharedPost,
        likeCount: Number(post.likeCount ?? 0), commentCount: Number(post.commentCount ?? 0),
        liked: like.exists, authorUid: post.authorUid, imageKeys: Array.isArray(post.imageKeys) ? post.imageKeys.slice(0, 3) : [],
        author: { nickname: profile.nickname ?? post.authorNickname ?? "Member", username: profile.username ?? "" },
        comments: commentItems,
      });
      if (items.length >= 20) break;
    }
    return Response.json({ items });
  } catch (e) { return handleError(e); }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser(req), body = await readJson(req), db = adminDb();
    if (typeof body.sharePostId === "string" && body.sharePostId) {
      const sourceRef = db.collection("communityPosts").doc(body.sharePostId), sourceSnap = await sourceRef.get();
      if (!sourceSnap.exists || sourceSnap.data()?.status !== "active") return new Response("Postingan asli tidak tersedia.", { status: 404 });
      const source = sourceSnap.data()!;
      const sourceProfile = (await db.collection("communityProfiles").doc(String(source.authorUid)).get()).data() ?? {};
      if (source.authorUid !== user.uid && sourceProfile.visibility === "private") {
        const follow = await db.collection("communityFollows").doc(user.uid + "_" + String(source.authorUid)).get();
        if (follow.data()?.status !== "active") return new Response("Anda tidak dapat membagikan postingan dari profil private.", { status: 403 });
      }
      const profile = (await db.collection("communityProfiles").doc(user.uid).get()).data() ?? {};
      const ref = db.collection("communityPosts").doc(), now = new Date().toISOString();
      await ref.set({ authorUid:user.uid, authorNickname:profile.nickname??user.name??"Member", body:"", type:"repost", imageKeys:[], sharedPostId:sourceRef.id, status:"active", visibility:profile.visibility??"public", likeCount:0, commentCount:0, createdAt:now, updatedAt:now, archiveAt:new Date(Date.now()+90*86400000).toISOString() });
      return Response.json({ok:true,id:ref.id,shared:true});
    }
    const text = str(body.body, 3000, "Isi postingan");
    const type = oneOf(body.type ?? "post", ["post", "setup", "article", "discussion"] as const, "Jenis postingan");
    const imageKeys = Array.isArray(body.imageKeys) ? body.imageKeys : [];
    if (imageKeys.length > 3 || imageKeys.some((key: unknown) => typeof key !== "string" || !key.startsWith(`community/${user.uid}/`) || !/^community\/[A-Za-z0-9_-]+\/[A-Za-z0-9-]+\.(jpg|png|webp)$/.test(key))) return new Response("Lampiran gambar tidak valid.", { status: 400 });
    const profile = (await db.collection("communityProfiles").doc(user.uid).get()).data() ?? {};
    const ref = db.collection("communityPosts").doc(), now = new Date().toISOString();
    await ref.set({
      authorUid: user.uid, authorNickname: profile.nickname ?? user.name ?? "Member",
      body: text, type, imageKeys, status: "active", visibility: profile.visibility ?? "public",
      likeCount: 0, commentCount: 0, createdAt: now, updatedAt: now,
      archiveAt: new Date(Date.now() + 90 * 86400000).toISOString(),
    });
    return Response.json({ ok: true, id: ref.id });
  } catch (e) { return handleError(e); }
}
