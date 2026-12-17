import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";
import { readJson, str } from "@/lib/validate";
import { notifyUser } from "@/lib/server/notifications";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, ctx: Ctx) {
  try {
    const user = await requireUser(req), { id } = await ctx.params, body = await readJson(req);
    const db = adminDb(), postRef = db.collection("communityPosts").doc(id), postSnap = await postRef.get();
    if (!postSnap.exists || postSnap.data()?.status !== "active") return new Response("Postingan tidak ditemukan.", { status: 404 });
    const post = postSnap.data()!;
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
    if (body.action === "comment") {
      const text = str(body.body, 1000, "Komentar");
      const profile = (await db.collection("communityProfiles").doc(user.uid).get()).data() ?? {};
      const ref = postRef.collection("comments").doc(), now = new Date().toISOString();
      await db.runTransaction(async tx => {
        const latest = await tx.get(postRef);
        if (!latest.exists || latest.data()?.status !== "active") throw new Response("Postingan tidak tersedia.", { status: 404 });
        tx.create(ref, { authorUid: user.uid, nickname: profile.nickname ?? user.name ?? "Member", body: text, createdAt: now });
        tx.update(postRef, { commentCount: FieldValue.increment(1), updatedAt: now });
      });
      if (post.authorUid !== user.uid) await notifyUser({ userId: post.authorUid, title: "Komentar baru", body: text.slice(0, 120), category: "community", preferenceKey: "notifyComments", deepLink: "/community" });
      return Response.json({ ok: true, id: ref.id });
    }
    return new Response("Aksi tidak dikenal.", { status: 400 });
  } catch (e) { return handleError(e); }
}

export async function DELETE(req: Request, ctx: Ctx) {
  try {
    const user = await requireUser(req), { id } = await ctx.params, db = adminDb();
    const ref = db.collection("communityPosts").doc(id), likeRef = ref.collection("likes").doc(user.uid);
    await db.runTransaction(async tx => {
      const [post, like] = await Promise.all([tx.get(ref), tx.get(likeRef)]);
      if (!post.exists) throw new Response("Postingan tidak ditemukan.", { status: 404 });
      if (like.exists) {
        tx.delete(likeRef);
        tx.update(ref, { likeCount: FieldValue.increment(-1), updatedAt: new Date().toISOString() });
      }
    });
    return Response.json({ ok: true, liked: false });
  } catch (e) { return handleError(e); }
}
