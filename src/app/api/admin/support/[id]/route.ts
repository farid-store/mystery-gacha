import { adminDb } from "@/lib/firebase/admin";
import { requireSupportStaff, handleError } from "@/lib/auth/server";
import { readJson, str, oneOf } from "@/lib/validate";
import { notifyUser } from "@/lib/server/notifications";

export const dynamic = "force-dynamic";
const STATUSES = ["open", "in_progress", "waiting_user", "resolved"] as const;

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireSupportStaff(req);
    const { id } = await context.params;
    if (!id || id.includes("/")) return new Response("ID tiket tidak valid.", { status: 400 });
    const ref = adminDb().collection("supportTickets").doc(id);
    const snap = await ref.get();
    if (!snap.exists) return new Response("Tiket tidak ditemukan.", { status: 404 });
    const messagesSnap = await ref.collection("messages").orderBy("createdAt", "asc").limit(200).get();
    await ref.update({ adminUnread: false });
    return Response.json({ ticket: { id: snap.id, ...snap.data() }, messages: messagesSnap.docs.map((d) => ({ id: d.id, ...d.data() })) });
  } catch (e) { return handleError(e); }
}

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireSupportStaff(req);
    const { id } = await context.params;
    if (!id || id.includes("/")) return new Response("ID tiket tidak valid.", { status: 400 });
    const body = await readJson(req);
    const message = str(body.message, 2000, "Balasan", false);
    const status = body.status === undefined ? undefined : oneOf(body.status, STATUSES, "Status");
    if (!message && !status) return new Response("Isi balasan atau pilih perubahan status.", { status: 400 });
    const db = adminDb();
    const ref = db.collection("supportTickets").doc(id);
    const snap = await ref.get();
    if (!snap.exists) return new Response("Tiket tidak ditemukan.", { status: 404 });
    const ticket = snap.data()!;
    const now = new Date().toISOString();
    const nextStatus = status ?? (message ? "waiting_user" : ticket.status);
    const patch: Record<string, unknown> = { status: nextStatus, updatedAt: now, adminUnread: false };
    if (message) {
      patch.lastMessage = message;
      patch.lastMessageAt = now;
      patch.messageCount = Number(ticket.messageCount ?? 0) + 1;
      patch.userUnread = true;
    }
    await db.runTransaction(async (tx) => {
      if (message) tx.create(ref.collection("messages").doc(), { sender: "admin", senderUid: admin.uid, senderEmail: admin.email ?? null, message, createdAt: now });
      tx.update(ref, patch);
      if (message && ticket.userId) {
        tx.set(db.collection("notifications").doc(), {
          audience: "user", userId: ticket.userId, category: "ticket_support",
          title: "Balasan baru dari Ticket Support",
          body: "Admin membalas tiket: " + String(ticket.subject ?? "Pengaduan"),
          deepLink: "/support?ticket=" + id, createdAt: now,
        });
      }
    });
    if (ticket.userId) await notifyUser({ userId: String(ticket.userId), title: message ? "Balasan Ticket Support" : "Status tiket diperbarui", body: message ? `Admin membalas tiket: ${String(ticket.subject ?? "Pengaduan")}` : `Status tiket "${String(ticket.subject ?? "Pengaduan")}" berubah menjadi ${nextStatus}.`, category: "ticket_support", deepLink: `/support?ticket=${id}`, createInbox: !message });
    await db.collection("adminLogs").add({ actorUid: admin.uid, action: message ? "support.reply" : "support.status", targetType: "supportTicket", targetId: id, createdAt: now });
    return Response.json({ ok: true, status: nextStatus });
  } catch (e) { return handleError(e); }
}
