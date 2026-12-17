import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const snap = await adminDb().collection("liveChats").orderBy("updatedAt", "desc").limit(200).get();
    const items = snap.docs.map((d) => {
      const x = d.data();
      return { id: d.id, userId: x.userId ?? null, userName: x.userName ?? "Pengunjung", userEmail: x.userEmail ?? null, status: x.status, lastMessage: x.lastMessage ?? "", messageCount: x.messageCount ?? 0, adminUnread: x.adminUnread === true, createdAt: x.createdAt, updatedAt: x.updatedAt };
    });
    return Response.json({ items, openCount: items.filter((x) => x.status !== "closed").length, unreadCount: items.filter((x) => x.adminUnread).length });
  } catch (e) { return handleError(e); }
}
