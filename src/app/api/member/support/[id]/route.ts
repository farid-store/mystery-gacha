import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";
import { readJson, str } from "@/lib/validate";
import { notifyAdmins } from "@/lib/server/notifications";

export const dynamic = "force-dynamic";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser(req);
    const { id } = await context.params;
    if (!id || id.includes("/")) return new Response("ID tiket tidak valid.", { status: 400 });
    const ref = adminDb().collection("supportTickets").doc(id);
    const snap = await ref.get();
    if (!snap.exists || snap.data()?.userId !== user.uid) return new Response("Tiket tidak ditemukan.", { status: 404 });
    const messagesSnap = await ref.collection("messages").orderBy("createdAt", "asc").limit(200).get();
    await ref.update({ userUnread: false });
    return Response.json({ ticket: { id: snap.id, ...snap.data() }, messages: messagesSnap.docs.map((d) => ({ id: d.id, ...d.data() })) });
  } catch (e) { return handleError(e); }
}

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser(req);
    const { id } = await context.params;
    if (!id || id.includes("/")) return new Response("ID tiket tidak valid.", { status: 400 });
    const body = await readJson(req);
    const message = str(body.message, 2000, "Pesan");
    const db = adminDb();
    const ref = db.collection("supportTickets").doc(id);
    const snap = await ref.get();
    if (!snap.exists || snap.data()?.userId !== user.uid) return new Response("Tiket tidak ditemukan.", { status: 404 });
    const now = new Date().toISOString();
    await db.runTransaction(async (tx) => {
      const current = await tx.get(ref);
      if (!current.exists || current.data()?.userId !== user.uid) throw new Response("Tiket tidak ditemukan.", { status: 404 });
      tx.create(ref.collection("messages").doc(), { sender: "user", senderUid: user.uid, message, createdAt: now });
      tx.update(ref, { status: "open", updatedAt: now, lastMessage: message, lastMessageAt: now, messageCount: Number(current.data()?.messageCount ?? 0) + 1, adminUnread: true, userUnread: false });
    });
    await notifyAdmins({ title: "Balasan Ticket Support", body: `${user.name ?? user.email ?? "Member"} mengirim pesan baru pada tiket #${id}.`, category: "ticket_support", deepLink: "/dashboard/support" });
    return Response.json({ ok: true });
  } catch (e) { return handleError(e); }
}
