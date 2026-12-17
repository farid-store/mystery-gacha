import { adminDb } from "@/lib/firebase/admin";
import { requireSupportStaff, handleError } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    await requireSupportStaff(req);
    const snap = await adminDb().collection("supportTickets").limit(200).get();
    const items = snap.docs.map((d) => {
      const x = d.data();
      return { id: d.id, userId: x.userId, userEmail: x.userEmail, userName: x.userName, subject: x.subject, category: x.category, status: x.status, createdAt: x.createdAt, updatedAt: x.updatedAt, lastMessage: x.lastMessage ?? "", messageCount: x.messageCount ?? 1, adminUnread: x.adminUnread === true };
    }).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    return Response.json({ items, openCount: items.filter((x) => x.status !== "resolved").length, unreadCount: items.filter((x) => x.adminUnread).length });
  } catch (e) { return handleError(e); }
}
