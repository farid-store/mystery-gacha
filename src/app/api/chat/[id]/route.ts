import { createHash } from "crypto";
import { adminDb } from "@/lib/firebase/admin";
import { adminAuth } from "@/lib/firebase/admin";
import { handleError } from "@/lib/auth/server";
import { readJson, str } from "@/lib/validate";
import { notifyAdmins } from "@/lib/server/notifications";

export const dynamic = "force-dynamic";
const hash = (value: string) => createHash("sha256").update(value).digest("hex");

async function authorize(req: Request, data: Record<string, unknown>) {
  const header = req.headers.get("authorization") ?? "";
  if (header.startsWith("Bearer ")) {
    try {
      const user = await adminAuth().verifyIdToken(header.slice(7));
      if (data.userId === user.uid) return { uid: user.uid, admin: false };
    } catch {}
  }
  const token = new URL(req.url).searchParams.get("accessToken") || "";
  if (token && data.guestTokenHash === hash(token)) return { uid: null, admin: false };
  return null;
}

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    if (!id || id.includes("/")) return new Response("ID chat tidak valid.", { status: 400 });
    const db = adminDb();
    const ref = db.collection("liveChats").doc(id);
    const snap = await ref.get();
    if (!snap.exists) return new Response("Percakapan tidak ditemukan.", { status: 404 });
    const data = snap.data()!;
    const access = await authorize(req, data);
    if (!access) return new Response("Akses percakapan ditolak.", { status: 403 });
    const messages = await ref.collection("messages").orderBy("createdAt", "asc").limit(300).get();
    await ref.update({ userUnread: false });
    return Response.json({ chat: { id, status: data.status, userName: data.userName }, messages: messages.docs.map((d) => ({ id: d.id, ...d.data() })) });
  } catch (e) { return handleError(e); }
}

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    if (!id || id.includes("/")) return new Response("ID chat tidak valid.", { status: 400 });
    const body = await readJson(req);
    const message = str(body.message, 2000, "Pesan");
    const db = adminDb();
    const ref = db.collection("liveChats").doc(id);
    const snap = await ref.get();
    if (!snap.exists) return new Response("Percakapan tidak ditemukan.", { status: 404 });
    const data = snap.data()!;
    const access = await authorize(req, data);
    if (!access) return new Response("Akses percakapan ditolak.", { status: 403 });
    if (data.status === "closed") return new Response("Percakapan sudah ditutup.", { status: 409 });
    const now = new Date().toISOString();
    await db.runTransaction(async (tx) => {
      tx.create(ref.collection("messages").doc(), { sender: "user", senderUid: access.uid, message, createdAt: now });
      tx.update(ref, { status: "open", updatedAt: now, lastMessage: message, lastMessageAt: now, messageCount: Number(data.messageCount ?? 0) + 1, adminUnread: true, userUnread: false });
    });
    return Response.json({ ok: true });
  } catch (e) { return handleError(e); }
}
