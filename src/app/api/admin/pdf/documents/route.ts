import { randomUUID } from "node:crypto";
import { PDFDocument } from "pdf-lib";
import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";
import { putPrivatePdf, deletePrivatePdf } from "@/lib/server/pdf-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const MAX_PDF_BYTES = 20 * 1024 * 1024;

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const snap = await adminDb().collection("pdfDocuments").orderBy("createdAt", "desc").limit(200).get();
    return Response.json({ items: snap.docs.map((d) => ({ id: d.id, ...d.data() })) });
  } catch (e) { return handleError(e); }
}

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const form = await req.formData();
    const file = form.get("file");
    const title = String(form.get("title") ?? "").trim().slice(0, 120);
    const description = String(form.get("description") ?? "").trim().slice(0, 1000);
    const tier = String(form.get("tier") ?? "");
    if (!(file instanceof File) || !title) return Response.json({ error: "File PDF dan judul wajib diisi." }, { status: 400 });
    if (tier !== "starter" && tier !== "advance") return Response.json({ error: "Kategori PDF tidak valid." }, { status: 400 });
    if (file.size < 8 || file.size > MAX_PDF_BYTES) return Response.json({ error: "Ukuran PDF maksimal 20 MB." }, { status: 400 });
    const bytes = Buffer.from(await file.arrayBuffer());
    if (bytes.subarray(0, 5).toString("ascii") !== "%PDF-") return Response.json({ error: "File bukan PDF yang valid." }, { status: 400 });
    const pdf = await PDFDocument.load(bytes, { ignoreEncryption: false });
    if (pdf.getPageCount() < 1) return Response.json({ error: "PDF tidak memiliki halaman." }, { status: 400 });
    const id = randomUUID();
    const key = `documents/${id}.pdf`;
    await putPrivatePdf(key, bytes, { documentId: id, tier });
    const now = new Date().toISOString();
    try {
      await adminDb().collection("pdfDocuments").doc(id).set({
        title, description, tier, storageKey: key, fileName: file.name.slice(0, 180),
        size: bytes.byteLength, pageCount: pdf.getPageCount(), active: true,
        createdAt: now, updatedAt: now, createdBy: admin.uid,
      });
    } catch (e) {
      await deletePrivatePdf(key);
      throw e;
    }
    await adminDb().collection("adminLogs").add({ actorUid: admin.uid, action: "pdf.document.upload", targetType: "pdfDocument", targetId: id, createdAt: now });
    return Response.json({ ok: true, id });
  } catch (e) { return handleError(e); }
}

export async function DELETE(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const body = await req.json();
    const id = typeof body.id === "string" ? body.id : "";
    if (!id || id.includes("/") || id.length > 128) return Response.json({ error: "ID dokumen tidak valid." }, { status: 400 });
    const db = adminDb();
    const ref = db.collection("pdfDocuments").doc(id);
    const snap = await ref.get();
    if (!snap.exists) return Response.json({ error: "Dokumen tidak ditemukan." }, { status: 404 });
    const data = snap.data()!;
    await ref.update({ active: false, updatedAt: new Date().toISOString(), deletedBy: admin.uid });
    if (typeof data.storageKey === "string") await deletePrivatePdf(data.storageKey);
    await db.collection("adminLogs").add({ actorUid: admin.uid, action: "pdf.document.delete", targetType: "pdfDocument", targetId: id, createdAt: new Date().toISOString() });
    return Response.json({ ok: true });
  } catch (e) { return handleError(e); }
}
