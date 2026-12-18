import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";
import { readJson, str, oneOf } from "@/lib/validate";
import { notifyUser } from "@/lib/server/notifications";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

async function canViewPost(db: FirebaseFirestore.Firestore, viewerUid: string, post: FirebaseFirestore.DocumentData) {
  if (post.authorUid === viewerUid) return true;
  const profile = (await db.collection("communityProfiles").doc(String(post.authorUid)).get()).data() ?? {};
  if (profile.visibility !== "private") return true;
  const follow = await db.collection("communityFollows").doc(viewerUid + "_" + String(post.authorUid)).get();
  return follow.data()?.status === "active";
}

export async function POST(req: Request, ctx: Ctx) {
  try {
    const user = await requireUser(req), { id } = await ctx.params, body = await readJson(req);
    const db = adminDb(), postRef = db.collection("communityPosts").doc(id), postSnap = await postRef.get();
    if (!postSnap.exists || postSnap.data()?.status !== "active") return new Response("Postingan tidak ditemukan.", { status: 404 });
    const post = postSnap.data()!;
    if (!(await canViewPost(db, user.uid, post))) return new Response("Anda tidak memiliki akses ke postingan ini.", { status: 403 });
    if (body.action === "like") {
      const likeRef = postRef.collection("likes").doc(user.uid);
      const result = await db.runTransaction(async tx => {
        const like = await tx.get(likeRef);
        if (like.exists) return false;
        tx.create(likeRef, { userId: user.uid, createdAt: new Date().toISOString() });
        tx.update(postRef, { likeCount: FieldValue.increment(1), updatedAt: new Date().toISOString() });
        return true;
      });
      if (result && post.authorUid !== user.uid) await notifyUser({ userId: post.authorUid, title: "Postingan disukai", body: "Seseorang menyukai postingan komunitas Anda.", category: "community", preferenceKey: "notifyLikes", deepLink: "/community" });
      return Response.json({ ok: true, liked: true });
    }
    const text = str(body.body, 1000, body.action === "reply" ? "Balasan" : "Komentar");
    const profile = (await db.collection("communityProfiles").doc(user.uid).get()).data() ?? {};
    const nickname = profile.nickname ?? user.name ?? "Member", now = new Date().toISOString();
    if (body.action === "comment") {
      const ref = postRef.collection("comments").doc();
      await db.runTransaction(async tx => {
        const latest = await tx.get(postRef);
        if (!latest.exists || latest.data()?.status !== "active") throw new Response("Postingan tidak tersedia.", { status: 404 });
        tx.create(ref, { authorUid: user.uid, nickname, body: text, createdAt: now });
        tx.update(postRef, { commentCount: FieldValue.increment(1), updatedAt: now });
      });
      if (post.authorUid !== user.uid) await notifyUser({ userId: post.authorUid, title: "Komentar baru", body: text.slice(0, 120), category: "community", preferenceKey: "notifyComments", deepLink: "/community" });
      return Response.json({ ok: true, id: ref.id });
    }
    if (body.action === "reply") {
      const commentId = str(body.commentId, 128, "Komentar tujuan");
      const commentRef = postRef.collection("comments").doc(commentId), replyRef = commentRef.collection("replies").doc();
      const parent = await commentRef.get();
      if (!parent.exists) return new Response("Komentar tujuan tidak ditemukan.", { status: 404 });
      await db.runTransaction(async tx => {
        const [latestPost, latestComment] = await Promise.all([tx.get(postRef), tx.get(commentRef)]);
        if (!latestPost.exists || latestPost.data()?.status !== "active" || !latestComment.exists) throw new Response("Komentar tidak tersedia.", { status: 404 });
        tx.create(replyRef, { authorUid: user.uid, nickname, body: text, createdAt: now });
        tx.update(postRef, { commentCount: FieldValue.increment(1), updatedAt: now });
      });
      const parentUid = String(parent.data()?.authorUid ?? "");
      const recipient = parentUid && parentUid !== user.uid ? parentUid : String(post.authorUid);
      if (recipient && recipient !== user.uid) await notifyUser({ userId: recipient, title: "Balasan komentar baru", body: text.slice(0, 120), category: "community", preferenceKey: "notifyComments", deepLink: "/community" });
      return Response.json({ ok: true, id: replyRef.id });
    }
    return new Response("Aksi tidak dikenal.", { status: 400 });
  } catch (e) { return handleError(e); }
}


export async function PUT(req: Request, ctx: Ctx) {
  try {
    const user = await requireUser(req), { id } = await ctx.params, body = await readJson(req);
    const text = str(body.body, 3000, "Isi postingan");
    const type = oneOf(body.type, ["post","setup","article","discussion"] as const, "Jenis postingan");
    const db = adminDb(), ref = db.collection("communityPosts").doc(id), snap = await ref.get();
    if (!snap.exists || snap.data()?.status !== "active") return new Response("Postingan tidak ditemukan.", {status:404});
    if (snap.data()?.authorUid !== user.uid) return new Response("Anda hanya dapat mengedit postingan sendiri.", {status:403});
    if (snap.data()?.sharedPostId) return new Response("Postingan bagikan tidak dapat diedit.", {status:400});
    await ref.update({body:text,type,updatedAt:new Date().toISOString()});
    return Response.json({ok:true});
  } catch(e) { return handleError(e); }
}

export async function DELETE(req: Request, ctx: Ctx) {
  try {
    const user = await requireUser(req), { id } = await ctx.params, db = adminDb();
    const ref = db.collection("communityPosts").doc(id), likeRef = ref.collection("likes").doc(user.uid);
    await db.runTransaction(async tx => {
      const [post, like] = await Promise.all([tx.get(ref), tx.get(likeRef)]);
      if (!post.exists || post.data()?.status !== "active") throw new Response("Postingan tidak ditemukan.", { status: 404 });
      if (like.exists) {
        tx.delete(likeRef);
        tx.update(ref, { likeCount: FieldValue.increment(-1), updatedAt: new Date().toISOString() });
      }
    });
    return Response.json({ ok: true, liked: false });
  } catch (e) { return handleError(e); }
}
