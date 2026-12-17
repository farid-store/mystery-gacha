import { adminDb } from "@/lib/firebase/admin";
import { handleError } from "@/lib/auth/server";
import { authorizeLiveChat } from "@/lib/server/live-chat";
import { getPrivateObject } from "@/lib/server/pdf-storage";
export const dynamic = "force-dynamic";
export async function GET(req: Request, context: { params: Promise<{ id: string; fileId: string }> }) {
  try {
    const { id, fileId } = await context.params;
    if (!id || id.includes("/") || !fileId || fileId.includes("/")) return new Response("File tidak valid.", { status: 400 });
    const ref = adminDb().collection("liveChats").doc(id), snap = await ref.get();
    if (!snap.exists) return new Response("Percakapan tidak ditemukan.", { status: 404 });
    if (!await authorizeLiveChat(req, snap.data()!)) return new Response("Akses percakapan ditolak.", { status: 403 });
    const fileSnap = await ref.collection("attachments").doc(fileId).get();
    if (!fileSnap.exists) return new Response("Lampiran tidak ditemukan.", { status: 404 });
    const file = fileSnap.data()!, object = await getPrivateObject(String(file.key));
    if (!object.Body) return new Response("File tidak tersedia.", { status: 404 });
    return new Response(object.Body.transformToWebStream(), { headers: {
      "Content-Type": String(file.contentType ?? "application/octet-stream"),
      "Content-Length": String(file.size ?? ""),
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(String(file.name ?? "attachment"))}`,
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    } });
  } catch (e) { return handleError(e); }
}