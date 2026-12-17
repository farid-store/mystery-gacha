import { adminDb } from "@/lib/firebase/admin";
import { requireSupportStaff, handleError } from "@/lib/auth/server";
import { notifyUser } from "@/lib/server/notifications";
export const dynamic = "force-dynamic";
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireSupportStaff(req), { id } = await context.params;
    if (!id || id.includes("/")) return new Response("ID chat tidak valid.", { status: 400 });
    const db = adminDb(), chatRef = db.collection("liveChats").doc(id), chatSnap = await chatRef.get();
    if (!chatSnap.exists) return new Response("Percakapan tidak ditemukan.", { status: 404 });
    const chat = chatSnap.data()!;
    if (!chat.userId) return new Response("Pengunjung perlu masuk atau membuat akun sebelum percakapan dapat dikonversi menjadi tiket support.", { status: 409 });
    if (chat.convertedTicketId) return Response.json({ ok: true, ticketId: chat.convertedTicketId, alreadyConverted: true });
    const messagesSnap = await chatRef.collection("messages").orderBy("createdAt","asc").limit(300).get();
    const ticketRef = db.collection("supportTickets").doc(), now = new Date().toISOString();
    await db.runTransaction(async (tx) => {
      const current = await tx.get(chatRef);
      if (!current.exists) throw new Error("Percakapan tidak ditemukan.");
      if (current.data()?.convertedTicketId) return;
      tx.create(ticketRef, {
        userId: chat.userId, userEmail: chat.userEmail ?? null, userName: chat.userName ?? null,
        subject: "Tindak lanjut Live Chat", category: "other", status: "open",
        createdAt: now, updatedAt: now, lastMessage: chat.lastMessage ?? "",
        lastMessageAt: chat.lastMessageAt ?? now, messageCount: messagesSnap.size,
        adminUnread: true, userUnread: false, source: "live_chat", sourceChatId: id,
      });
      for (const m of messagesSnap.docs) tx.create(ticketRef.collection("messages").doc(m.id), {
        sender: m.data().sender, senderUid: m.data().senderUid ?? null, message: m.data().message ?? "",
        attachment: m.data().attachment ?? null, createdAt: m.data().createdAt ?? now,
      });
      tx.update(chatRef, { convertedTicketId: ticketRef.id, status: "closed", updatedAt: now, convertedAt: now, convertedBy: admin.uid });
    });
    await notifyUser({ userId: String(chat.userId), title: "Live Chat menjadi Ticket Support", body: "Percakapan Anda diteruskan ke Ticket Support agar dapat ditindaklanjuti.", category: "ticket_support", deepLink: `/support?ticket=${ticketRef.id}` });
    return Response.json({ ok: true, ticketId: ticketRef.id });
  } catch (e) { return handleError(e); }
}