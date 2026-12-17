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
    const ref = adminDb().collection("liveChats").doc(id);
    const snap = await ref.get();
    if (!snap.exists) return new Response("Percakapan tidak ditemukan.", { status: 404 });
    const messages = await ref.collection("messages").orderBy("createdAt", "asc").limit(300).get();
    await ref.update({ adminUnread: false });
    const data = snap.data()!;
    const { guestTokenHash: _privateGuestTokenHash, ...safeChat } = data;
    return Response.json({ chat: { id, ...safeChat }, messages: messages.docs.map((d) => ({ id: d.id, ...d.data() })) });
  } catch (e) { return handleError(e); }
}

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireAdmin(req);
    const { id } = await context.params;
    if (!id || id.includes("/")) return new Response("ID chat tidak valid.", { status: 400 });
    const body = await readJson(req);
    const message = str(body.message, 2000, "Balasan", false);
    const status = body.status === undefined ? undefined : oneOf(body.status, STATUSES, "Status");
    if (!message && !status) return new Response("Balasan atau status wajib diisi.", { status: 400 });
    const db = adminDb();
    const ref = db.collection("liveChats").doc(id);
    const snap = await ref.get();
    if (!snap.exists) return new Response("Percakapan tidak ditemukan.", { status: 404 });
    const chat = snap.data()!;
    const now = new Date().toISOString();
    const patch: Record<string, unknown> = { updatedAt: now, adminUnread: false };
    if (status) patch.status = status;
    if (message) {
      patch.lastMessage = message;
      patch.lastMessageAt = now;
      patch.messageCount = Number(chat.messageCount ?? 0) + 1;
      patch.userUnread = true;
    }
    await db.runTransaction(async (tx) => {
      if (message) tx.create(ref.collection("messages").doc(), { sender: "admin", senderUid: admin.uid, message, createdAt: now });
      tx.update(ref, patch);
      if (message && chat.userId) {
        tx.set(db.collection("notifications").doc(), {
          audience: "user", userId: chat.userId, category: "live_chat",
          title: "Balasan baru dari Live Chat",
          body: "Tim Golden Break Support membalas percakapan Anda.",
          deepLink: "/support", createdAt: now,
        });
      }
    });
    if (message && chat.userId) await notifyUser({ userId: String(chat.userId), title: "Balasan baru dari Live Chat", body: "Tim Golden Break Support membalas percakapan Anda.", category: "live_chat", deepLink: "/support", createInbox: false });
    await db.collection("adminLogs").add({ actorUid: admin.uid, action: message ? "livechat.reply" : "livechat.status", targetType: "liveChat", targetId: id, createdAt: now });
    return Response.json({ ok: true });
  } catch (e) { return handleError(e); }
}
