import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";
import { readJson, str, oneOf } from "@/lib/validate";
import { notifyUser } from "@/lib/server/notifications";
export const dynamic = "force-dynamic";
const STATUSES = ["open", "closed"] as const;

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin(req);
    const { id } = await context.params;
    if (!id || id.includes("/")) return new Response("ID chat tidak valid.", { status: 400 });
    const db = adminDb(), ref = db.collection("liveChats").doc(id), snap = await ref.get();
    if (!snap.exists) return new Response("Percakapan tidak ditemukan.", { status: 404 });
    const messages = await ref.collection("messages").orderBy("createdAt", "asc").limit(300).get();
    const now = new Date().toISOString(), batch = db.batch();
    messages.docs.filter((d) => d.data().sender === "user" && !d.data().readAt).forEach((d) => batch.update(d.ref, { deliveredAt: d.data().deliveredAt ?? now, readAt: now }));
    batch.update(ref, { adminUnread: false });
    await batch.commit();
    const data = snap.data()!, { guestTokenHash: _privateGuestTokenHash, ...safeChat } = data;
    return Response.json({ chat: { id, ...safeChat }, messages: messages.docs.map((d) => ({ id: d.id, ...d.data() })) });
  } catch (e) { return handleError(e); }
}

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireAdmin(req), { id } = await context.params;
    if (!id || id.includes("/")) return new Response("ID chat tidak valid.", { status: 400 });
    const body = await readJson(req);
    const message = str(body.message ?? "", 2000, "Balasan", false);
    const status = body.status === undefined ? undefined : oneOf(body.status, STATUSES, "Status");
    const assignedAdminUid = typeof body.assignedAdminUid === "string" ? body.assignedAdminUid : undefined;
    const attachmentId = typeof body.attachmentId === "string" ? body.attachmentId : "";
    if (!message && !status && assignedAdminUid === undefined && !attachmentId) return new Response("Balasan atau status wajib diisi.", { status: 400 });
    const db = adminDb(), ref = db.collection("liveChats").doc(id), snap = await ref.get();
    if (!snap.exists) return new Response("Percakapan tidak ditemukan.", { status: 404 });
    const chat = snap.data()!;
    const attachmentSnap = attachmentId ? await ref.collection("attachments").doc(attachmentId).get() : null;
    if (attachmentId && (!attachmentSnap?.exists || attachmentSnap.data()?.uploadedBy !== admin.uid)) return new Response("Lampiran tidak valid.", { status: 400 });
    const displayMessage = message || (attachmentId ? "Admin mengirim gambar" : "");
    const now = new Date().toISOString(), patch: Record<string, unknown> = { updatedAt: now, adminUnread: false, typingAdminUntil: 0 };
    if (status) patch.status = status;
    if (assignedAdminUid !== undefined) {
      if (assignedAdminUid) {
        const assigned = await db.collection("users").doc(assignedAdminUid).get();
        if (!assigned.exists || assigned.data()?.isAdmin !== true) return new Response("Admin tujuan tidak valid.", { status: 400 });
        patch.assignedAdminName = assigned.data()?.name ?? assigned.data()?.email ?? "Admin";
      } else patch.assignedAdminName = null;
      patch.assignedAdminUid = assignedAdminUid || null;
    }
    if (message || attachmentId) {
      patch.lastMessage = displayMessage; patch.lastMessageAt = now;
      patch.messageCount = Number(chat.messageCount ?? 0) + 1; patch.userUnread = true;
    }
    await db.runTransaction(async (tx) => {
      if (message || attachmentId) tx.create(ref.collection("messages").doc(), {
        sender: "admin", senderUid: admin.uid, message: displayMessage,
        attachment: attachmentSnap ? { id: attachmentId, name: attachmentSnap.data()?.name, contentType: attachmentSnap.data()?.contentType, size: attachmentSnap.data()?.size } : null,
        deliveryStatus: "sent", createdAt: now,
      });
      tx.update(ref, patch);
      if ((message || attachmentId) && chat.userId) tx.set(db.collection("notifications").doc(), {
        audience: "user", userId: chat.userId, category: "live_chat",
        title: "Balasan baru dari Live Chat", body: "Tim Golden Break Support membalas percakapan Anda.",
        deepLink: "/support", createdAt: now,
      });
    });
    if ((message || attachmentId) && chat.userId) await notifyUser({ userId: String(chat.userId), title: "Balasan baru dari Live Chat", body: "Tim Golden Break Support membalas percakapan Anda.", category: "live_chat", deepLink: "/support", createInbox: false });
    if (assignedAdminUid && assignedAdminUid !== admin.uid) await notifyUser({ userId: assignedAdminUid, title: "Live Chat ditugaskan kepada Anda", body: `Percakapan dari ${String(chat.userName ?? "pengunjung")} memerlukan tindak lanjut.`, category: "live_chat", deepLink: "/dashboard/chat" });
    await db.collection("adminLogs").add({ actorUid: admin.uid, action: message || attachmentId ? "livechat.reply" : assignedAdminUid !== undefined ? "livechat.assign" : "livechat.status", targetType: "liveChat", targetId: id, createdAt: now });
    return Response.json({ ok: true });
  } catch (e) { return handleError(e); }
}