import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";
import { readJson, str, oneOf } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const user = await requireUser(req), body = await readJson(req);
    const type = oneOf(body.targetType, ["post", "comment", "reply"] as const, "Jenis konten");
    const postId = str(body.postId, 128, "ID postingan");
    const reason = oneOf(body.reason, ["spam", "harassment", "hate", "scam", "sexual", "violence", "other"] as const, "Alasan laporan");
    const detail = str(body.detail ?? "", 500, "Keterangan", false);
    const ids = [postId, String(body.commentId ?? ""), String(body.replyId ?? "")];
    if (ids.some(v => v.includes("/"))) return new Response("ID tidak valid.", { status: 400 });
    const db = adminDb(), postRef = db.collection("communityPosts").doc(postId), postSnap = await postRef.get();
    if (!postSnap.exists || postSnap.data()?.status !== "active") return new Response("Konten tidak ditemukan.", { status: 404 });
    let targetRef: FirebaseFirestore.DocumentReference = postRef;
    if (type === "post") {
      if (postSnap.data()?.authorUid === user.uid) return new Response("Anda tidak dapat melaporkan konten sendiri.", { status: 400 });
    } else {
      const commentId = str(body.commentId, 128, "ID komentar");
      const commentRef = postRef.collection("comments").doc(commentId);
      targetRef = type === "comment" ? commentRef : commentRef.collection("replies").doc(str(body.replyId, 128, "ID balasan"));
    }
    const targetSnap = await targetRef.get();
    if (!targetSnap.exists || targetSnap.data()?.authorUid === user.uid) return new Response("Konten tidak ditemukan atau tidak dapat dilaporkan.", { status: 404 });
    const ref = db.collection("communityReports").doc(), now = new Date().toISOString();
    await ref.create({
      reporterUid: user.uid, targetType: type, postId,
      commentId: type === "post" ? null : String(body.commentId),
      replyId: type === "reply" ? String(body.replyId) : null,
      targetAuthorUid: targetSnap.data()?.authorUid ?? postSnap.data()?.authorUid,
      reason, detail, status: "open", createdAt: now, updatedAt: now,
    });
    return Response.json({ ok: true, id: ref.id });
  } catch (e) { return handleError(e); }
}
