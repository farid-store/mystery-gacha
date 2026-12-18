import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";
import { readJson, oneOf } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function GET(req: Request, context: { params: Promise<{ conversationId: string }> }) {
  try {
    const user = await requireUser(req), { conversationId } = await context.params, db = adminDb();
    const ref = db.collection("communityConversations").doc(conversationId), snap = await ref.get();
    if (!snap.exists) return new Response("Percakapan tidak ditemukan.", { status: 404 });
    const data = snap.data()!;
    if (!(data.participants ?? []).includes(user.uid) || data.status === "rejected") return new Response("Akses percakapan ditolak.", { status: 403 });
    const otherUid = (data.participants as string[]).find(uid => uid !== user.uid);
    const [profileSnap, messagesSnap] = await Promise.all([
      db.collection("communityProfiles").doc(String(otherUid)).get(),
      ref.collection("messages").orderBy("createdAt", "asc").limit(100).get(),
    ]);
    const profile = profileSnap.data() ?? {};
    return Response.json({
      conversation: { id: snap.id, status: data.status ?? "pending", requestDirection: data.requestRecipientUid === user.uid ? "received" : "sent",
        other: { uid: otherUid, nickname: profile.nickname ?? "Member", username: profile.username ?? "" },
        requestSenderUid: data.requestSenderUid ?? "" },
      messages: messagesSnap.docs.map(d => ({ id: d.id, senderUid: d.data().senderUid, body: d.data().body, createdAt: d.data().createdAt })),
    });
  } catch (e) { return handleError(e); }
}

export async function POST(req: Request, context: { params: Promise<{ conversationId: string }> }) {
  try {
    const user = await requireUser(req), { conversationId } = await context.params, body = await readJson(req);
    const action = oneOf(body.action, ["accept", "reject", "read"] as const, "Tindakan");
    const db = adminDb(), ref = db.collection("communityConversations").doc(conversationId);
    const result = await db.runTransaction(async tx => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw new Response("Percakapan tidak ditemukan.", { status: 404 });
      const data = snap.data()!;
      if (!(data.participants ?? []).includes(user.uid)) throw new Response("Akses ditolak.", { status: 403 });
      if (action === "accept" || action === "reject") {
        if (data.status !== "pending" || data.requestRecipientUid !== user.uid) throw new Response("Tidak ada permintaan pesan untuk diproses.", { status: 409 });
        if (action === "accept") tx.update(ref, { status: "accepted", acceptedAt: new Date().toISOString(), unreadByUid: { ...(data.unreadByUid ?? {}), [user.uid]: 0 } });
        else tx.update(ref, { status: "rejected", rejectedAt: new Date().toISOString() });
        return { status: action === "accept" ? "accepted" : "rejected" };
      }
      if (Number(data.unreadByUid?.[user.uid] ?? 0) > 0) {
        tx.update(ref, { unreadByUid: { ...(data.unreadByUid ?? {}), [user.uid]: 0 }, ["lastReadAt." + user.uid]: new Date().toISOString() });
      }
      return { status: data.status ?? "pending" };
    });
    return Response.json({ ok: true, ...result });
  } catch (e) { return handleError(e); }
}
