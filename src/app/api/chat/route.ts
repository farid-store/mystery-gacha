import { randomBytes, createHash } from "crypto";
import { adminDb } from "@/lib/firebase/admin";
import { adminAuth } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";
import { readJson, str } from "@/lib/validate";
import { notifyAdmins } from "@/lib/server/notifications";

export const dynamic = "force-dynamic";
const hash = (value: string) => createHash("sha256").update(value).digest("hex");

async function optionalUser(req: Request) {
  const header = req.headers.get("authorization") ?? "";
  if (!header.startsWith("Bearer ")) return null;
  try { return await adminAuth().verifyIdToken(header.slice(7)); } catch { return null; }
}

export async function POST(req: Request) {
  try {
    const user = await optionalUser(req);
    const body = await readJson(req);
    const message = str(body.message, 2000, "Pesan");
    const guestName = user ? null : str(body.name, 80, "Nama");
    const guestEmail = user || !body.email ? null : str(body.email, 160, "Email", false);
    const db = adminDb();
    const now = new Date().toISOString();
    const accessToken = user ? null : randomBytes(32).toString("hex");
    const ref = db.collection("liveChats").doc();
    await ref.set({
      userId: user?.uid ?? null,
      userName: user?.name ?? user?.email ?? guestName,
      userEmail: user?.email ?? guestEmail,
      guestTokenHash: accessToken ? hash(accessToken) : null,
      status: "open",
      lastMessage: message,
      lastMessageAt: now,
      messageCount: 1,
      adminUnread: true,
      userUnread: false,
      createdAt: now,
      updatedAt: now,
    });
    await ref.collection("messages").add({
      sender: "user", senderUid: user?.uid ?? null, message, createdAt: now,
    });
    await notifyAdmins({ title: "Chat baru dari pengunjung", body: `${user?.name ?? user?.email ?? guestName ?? "Pengunjung"} memulai percakapan Live Chat.`, category: "live_chat", deepLink: "/dashboard/chat" });
    return Response.json({ id: ref.id, accessToken });
  } catch (e) { return handleError(e); }
}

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
