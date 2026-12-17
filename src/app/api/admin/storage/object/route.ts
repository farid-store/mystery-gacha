import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";
import { deletePrivateObject, getPrivateObject } from "@/lib/server/pdf-storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function validKey(key: string) {
  return Boolean(key && !key.startsWith("/") && !key.includes("..") && !key.includes("\\") && (key.startsWith("documents/") || key.startsWith("live-chat/")));
}

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const key = new URL(req.url).searchParams.get("key") ?? "";
    if (!validKey(key)) return new Response("Kunci file tidak valid.", { status: 400 });
    const object = await getPrivateObject(key);
    if (!object.Body) return new Response("File tidak ditemukan.", { status: 404 });
    const filename = key.split("/").pop() ?? "download";
    return new Response(object.Body.transformToWebStream(), { headers: {
      "Content-Type": object.ContentType ?? "application/octet-stream",
      "Content-Length": String(object.ContentLength ?? ""),
      "Content-Disposition": `attachment; filename="${filename.replace(/[^a-zA-Z0-9._-]/g, "_")}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    }});
  } catch (e) { return handleError(e); }
}

export async function DELETE(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const key = new URL(req.url).searchParams.get("key") ?? "";
    if (!validKey(key)) return new Response("Kunci file tidak valid.", { status: 400 });
    const db = adminDb();
    if (key.startsWith("documents/")) {
      const refs = await db.collection("pdfDocuments").where("storageKey", "==", key).limit(1).get();
      if (!refs.empty) return Response.json({ error: "File masih tertaut ke dokumen PDF. Hapus atau ganti dokumen melalui menu PDF Module." }, { status: 409 });
    } else {
      const [, chatId, filename] = key.split("/");
      const fileId = filename?.replace(/\.[^.]+$/, "");
      if (!chatId || !fileId) return new Response("Kunci lampiran tidak valid.", { status: 400 });
      const ref = db.collection("liveChats").doc(chatId).collection("attachments").doc(fileId);
      const snap = await ref.get();
      if (snap.exists) return Response.json({ error: "File masih tertaut ke percakapan. File aktif tidak dapat dihapus dari Storage Manager." }, { status: 409 });
    }
    await deletePrivateObject(key);
    await db.collection("adminLogs").add({ actorUid: admin.uid, action: "storage.orphan.delete", targetType: "storageObject", targetId: key, createdAt: new Date().toISOString() });
    return Response.json({ ok: true });
  } catch (e) { return handleError(e); }
}
