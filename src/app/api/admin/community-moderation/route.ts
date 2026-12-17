import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";
import { readJson, str, oneOf } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const status = new URL(req.url).searchParams.get("status") ?? "open";
    if (!["open", "resolved", "all"].includes(status)) return new Response("Filter tidak valid.", { status: 400 });
    const db = adminDb(), snap = await db.collection("communityReports").orderBy("createdAt", "desc").limit(200).get();
    const reports = await Promise.all(snap.docs.filter(d => status === "all" || d.data().status === status).map(async d => {
      const x = d.data();
      const [reporter, author] = await Promise.all([
        db.collection("users").doc(String(x.reporterUid)).get(),
        db.collection("users").doc(String(x.targetAuthorUid)).get(),
      ]);
      let targetRef: FirebaseFirestore.DocumentReference = db.collection("communityPosts").doc(String(x.postId));
      if (x.targetType !== "post") {
        targetRef = targetRef.collection("comments").doc(String(x.commentId));
        if (x.targetType === "reply") targetRef = targetRef.collection("replies").doc(String(x.replyId));
      }
      const target = await targetRef.get();
      return { id: d.id, ...x, reporterName: reporter.data()?.displayName ?? reporter.data()?.email ?? "Member",
        authorName: author.data()?.displayName ?? author.data()?.email ?? "Member",
        contentPreview: String(target.data()?.body ?? "").slice(0, 500) };
    }));
    return Response.json({ reports });
  } catch (e) { return handleError(e); }
}

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin(req), body = await readJson(req);
    const reportId = str(body.reportId, 128, "ID laporan");
    const action = oneOf(body.action, ["hide", "restore", "resolve", "reopen"] as const, "Tindakan");
    const db = adminDb(), reportRef = db.collection("communityReports").doc(reportId), snap = await reportRef.get();
    if (!snap.exists) return new Response("Laporan tidak ditemukan.", { status: 404 });
    const report = snap.data()!, postRef = db.collection("communityPosts").doc(String(report.postId));
    let targetRef: FirebaseFirestore.DocumentReference = postRef;
    if (report.targetType !== "post") {
      targetRef = postRef.collection("comments").doc(String(report.commentId));
      if (report.targetType === "reply") targetRef = targetRef.collection("replies").doc(String(report.replyId));
    }
    const now = new Date().toISOString();
    if (action === "hide" || action === "restore") {
      const target = await targetRef.get();
      if (!target.exists) return new Response("Konten target tidak ditemukan.", { status: 404 });
      if (report.targetType === "post") {
        await targetRef.update({ status: action === "hide" ? "hidden" : "active", moderationUpdatedAt: now, moderationUpdatedBy: admin.uid });
      } else {
        await targetRef.update({ moderationStatus: action === "hide" ? "hidden" : "active", moderationUpdatedAt: now, moderationUpdatedBy: admin.uid });
      }
    }
    const status = action === "resolve" || action === "hide" ? "resolved" : action === "reopen" ? "open" : report.status;
    await reportRef.update({ status, reviewedBy: admin.uid, reviewedAt: now, updatedAt: now, resolution: action });
    await db.collection("adminLogs").add({
      actorUid: admin.uid, action: "community.moderation." + action,
      targetType: report.targetType, targetId: reportId,
      postId: report.postId, commentId: report.commentId ?? null, replyId: report.replyId ?? null,
      createdAt: now,
    });
    return Response.json({ ok: true, status });
  } catch (e) { return handleError(e); }
}
