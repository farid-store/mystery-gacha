import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";
import { readJson, str, oneOf } from "@/lib/validate";
import { notifyAdmins } from "@/lib/server/notifications";

export const dynamic = "force-dynamic";

const CATEGORIES = ["account", "verification", "payment", "pdf", "reward", "technical", "other"] as const;

export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const snap = await adminDb().collection("supportTickets").where("userId", "==", user.uid).limit(100).get();
    const items = snap.docs.map((d) => {
      const x = d.data();
      return { id: d.id, subject: x.subject, category: x.category, status: x.status, createdAt: x.createdAt, updatedAt: x.updatedAt, lastMessage: x.lastMessage ?? "", messageCount: x.messageCount ?? 1, userUnread: x.userUnread === true };
    }).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    return Response.json({ items, unreadCount: items.filter((x) => x.userUnread).length });
  } catch (e) { return handleError(e); }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const body = await readJson(req);
    const subject = str(body.subject, 120, "Subjek");
    const message = str(body.message, 2000, "Pesan");
    const category = oneOf(body.category, CATEGORIES, "Kategori");
    const db = adminDb();
    const now = new Date().toISOString();
    const ref = db.collection("supportTickets").doc();
    const messageRef = ref.collection("messages").doc();
    await db.runTransaction(async (tx) => {
      tx.create(ref, {
        userId: user.uid, userEmail: user.email ?? null, userName: user.name ?? null,
        subject, category, status: "open", createdAt: now, updatedAt: now,
        lastMessage: message, lastMessageAt: now, messageCount: 1, adminUnread: true, userUnread: false,
      });
      tx.create(messageRef, { sender: "user", senderUid: user.uid, message, createdAt: now });
    });
    await notifyAdmins({ title: "Ticket Support baru", body: `${user.name ?? user.email ?? "Member"}: ${subject}`, category: "ticket_support", deepLink: "/dashboard/support" });
    return Response.json({ ok: true, id: ref.id });
  } catch (e) { return handleError(e); }
}
