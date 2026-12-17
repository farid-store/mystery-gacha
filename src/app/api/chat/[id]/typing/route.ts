import { adminDb } from "@/lib/firebase/admin";
import { handleError } from "@/lib/auth/server";
import { readJson } from "@/lib/validate";
import { authorizeLiveChat } from "@/lib/server/live-chat";
export const dynamic = "force-dynamic";
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    if (!id || id.includes("/")) return new Response("ID chat tidak valid.", { status: 400 });
    const ref = adminDb().collection("liveChats").doc(id);
    const snap = await ref.get();
    if (!snap.exists) return new Response("Percakapan tidak ditemukan.", { status: 404 });
    const access = await authorizeLiveChat(req, snap.data()!);
    if (!access) return new Response("Akses percakapan ditolak.", { status: 403 });
    if (snap.data()?.status === "closed") return new Response("Percakapan sudah ditutup.", { status: 409 });
    const body = await readJson(req);
    const field = access.kind === "admin" ? "typingAdminUntil" : "typingUserUntil";
    await ref.update({ [field]: body.typing === false ? 0 : Date.now() + 5000 });
    return Response.json({ ok: true });
  } catch (e) { return handleError(e); }
}