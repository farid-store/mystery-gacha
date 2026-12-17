import { adminDb } from "@/lib/firebase/admin";
import { handleError } from "@/lib/auth/server";
import { readJson, str } from "@/lib/validate";
import { notifyAdmins } from "@/lib/server/notifications";
import { authorizeLiveChat } from "@/lib/server/live-chat";
export const dynamic = "force-dynamic";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    if (!id || id.includes("/")) return new Response("ID chat tidak valid.", { status: 400 });
    const db = adminDb(), ref = db.collection("liveChats").doc(id), snap = await ref.get();
    if (!snap.exists) return new Response("Percakapan tidak ditemukan.", { status: 404 });
    const data = snap.data()!, access = await authorizeLiveChat(req, data);
    if (!access || access.kind === "admin") return new Response("Akses percakapan ditolak.", { status: 403 });
    const messages = await ref.collection("messages").orderBy("createdAt", "asc").limit(300).get();
    const now = new Date().toISOString(), batch = db.batch();
    messages.docs.filter((d) => d.data().sender === "admin" && !d.data().readAt).forEach((d) => batch.update(d.ref, { deliveredAt: d.data().deliveredAt ?? now, readAt: now }));
    batch.update(ref, { userUnread: false });
    await batch.commit();
    return Response.json({ chat: { id, status: data.status, userName: data.userName, typingAdminUntil: data.typingAdminUntil ?? 0 }, messages: messages.docs.map((d) => ({ id: d.id, ...d.data() })) });
  } catch (e) { return handleError(e); }
}

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    if (!id || id.includes("/")) return new Response("ID chat tidak valid.", { status: 400 });
    const body = await readJson(req), message = str(body.message ?? "", 2000, "Pesan", false);
    const attachmentId = typeof body.attachmentId === "string" ? body.attachmentId : "";
    if (!message && !attachmentId) return new Response("Pesan atau lampiran wajib diisi.", { status: 400 });
    const db = adminDb(), ref = db.collection("liveChats").doc(id), snap = await ref.get();
    if (!snap.exists) return new Response("Percakapan tidak ditemukan.", { status: 404 });
    const data = snap.data()!, access = await authorizeLiveChat(req, data);
    if (!access || access.kind === "admin") return new Response("Akses percakapan ditolak.", { status: 403 });
    if (data.status === "closed") return new Response("Percakapan sudah ditutup.", { status: 409 });
    const attachmentSnap = attachmentId ? await ref.collection("attachments").doc(attachmentId).get() : null;
    if (attachmentId && (!attachmentSnap?.exists || attachmentSnap.data()?.uploadedBy !== access.uid)) return new Response("Lampiran tidak valid.", { status: 400 });
    const displayMessage = message || "Mengirim gambar", now = new Date().toISOString();
    await db.runTransaction(async (tx) => {
      tx.create(ref.collection("messages").doc(), {
        sender: "user", senderUid: access.uid, message: displayMessage,
        attachment: attachmentSnap ? { id: attachmentId, name: attachmentSnap.data()?.name, contentType: attachmentSnap.data()?.contentType, size: attachmentSnap.data()?.size } : null,
        deliveryStatus: "sent", createdAt: now,
      });
      tx.update(ref, { status: "open", updatedAt: now, lastMessage: displayMessage, lastMessageAt: now, messageCount: Number(data.messageCount ?? 0) + 1, adminUnread: true, userUnread: false, typingUserUntil: 0 });
    });
    await notifyAdmins({ title: "Pesan Live Chat baru", body: `${data.userName ?? "Pengunjung"} mengirim pesan baru.`, category: "live_chat", deepLink: "/dashboard/chat" });
    return Response.json({ ok: true });
  } catch (e) { return handleError(e); }
}