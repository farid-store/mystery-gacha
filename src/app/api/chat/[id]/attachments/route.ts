import { randomUUID } from "crypto";
import { adminDb } from "@/lib/firebase/admin";
import { handleError } from "@/lib/auth/server";
import { authorizeLiveChat } from "@/lib/server/live-chat";
import { putPrivateObject } from "@/lib/server/pdf-storage";
export const dynamic = "force-dynamic";
const TYPES: Record<string,string> = { "image/jpeg":"jpg", "image/png":"png", "image/webp":"webp", "image/gif":"gif" };
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    if (!id || id.includes("/")) return new Response("ID chat tidak valid.", { status: 400 });
    const db = adminDb(), ref = db.collection("liveChats").doc(id), snap = await ref.get();
    if (!snap.exists) return new Response("Percakapan tidak ditemukan.", { status: 404 });
    const access = await authorizeLiveChat(req, snap.data()!);
    if (!access) return new Response("Akses percakapan ditolak.", { status: 403 });
    if (snap.data()?.status === "closed") return new Response("Percakapan sudah ditutup.", { status: 409 });
    const form = await req.formData(), file = form.get("file");
    if (!(file instanceof File)) return new Response("Pilih gambar terlebih dahulu.", { status: 400 });
    const ext = TYPES[file.type];
    if (!ext) return new Response("Format gambar harus JPG, PNG, WEBP, atau GIF.", { status: 415 });
    if (file.size <= 0 || file.size > 5 * 1024 * 1024) return new Response("Ukuran gambar maksimal 5 MB.", { status: 413 });
    const fileId = randomUUID(), key = `live-chat/${id}/${fileId}.${ext}`;
    await putPrivateObject(key, Buffer.from(await file.arrayBuffer()), file.type, { chatId: id, uploadedBy: access.uid ?? "guest" });
    const attachment = { id: fileId, key, name: file.name.slice(0,180), contentType: file.type, size: file.size, uploadedBy: access.uid, createdAt: new Date().toISOString() };
    await ref.collection("attachments").doc(fileId).set(attachment);
    return Response.json({ attachment: { id: fileId, name: attachment.name, contentType: file.type, size: file.size } });
  } catch (e) { return handleError(e); }
}