import { adminDb } from "@/lib/firebase/admin";
import { requireSupportStaff, handleError } from "@/lib/auth/server";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  try {
    await requireSupportStaff(req);
    const db = adminDb(), snap = await db.collection("liveChats").orderBy("updatedAt", "desc").limit(200).get();
    const items = snap.docs.map((d) => { const x = d.data(); return {
      id: d.id, userId: x.userId ?? null, userName: x.userName ?? "Pengunjung", userEmail: x.userEmail ?? null,
      status: x.status, lastMessage: x.lastMessage ?? "", messageCount: x.messageCount ?? 0,
      adminUnread: x.adminUnread === true, assignedAdminUid: x.assignedAdminUid ?? null,
      assignedAdminName: x.assignedAdminName ?? null, convertedTicketId: x.convertedTicketId ?? null, createdAt: x.createdAt, updatedAt: x.updatedAt,
    }; });
    const adminSnap = await db.collection("chatPresence").get();
    const admins = adminSnap.docs.map((d) => ({ uid: d.id, name: d.data().name ?? "Admin" }));
    return Response.json({ admins, items, openCount: items.filter((x) => x.status !== "closed").length, unreadCount: items.filter((x) => x.adminUnread).length });
  } catch (e) { return handleError(e); }
}