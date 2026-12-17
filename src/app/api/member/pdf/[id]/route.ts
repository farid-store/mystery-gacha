import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";
import { memberPdfAccess, canReadPdf } from "@/lib/server/pdf-access";
import { getPrivatePdf } from "@/lib/server/pdf-storage";
import { stampPdfForMember } from "@/lib/server/pdf-watermark";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser(req);
    const { id } = await context.params;
    if (!id || id.includes("/") || id.length > 128) return new Response("Dokumen tidak valid.", { status: 400 });
    const ref = adminDb().collection("pdfDocuments").doc(id);
    const snap = await ref.get();
    if (!snap.exists || snap.data()?.active !== true) return new Response("Dokumen tidak ditemukan.", { status: 404 });
    const data = snap.data()!;
    const access = await memberPdfAccess(user.uid);
    if (!canReadPdf(String(data.tier), access)) return new Response("Akses PDF tidak tersedia.", { status: 403 });
    const object = await getPrivatePdf(String(data.storageKey));
    if (!object.Body) return new Response("File PDF tidak ditemukan.", { status: 404 });
    const source = await object.Body.transformToByteArray();
    const stamped = await stampPdfForMember(source, { uid: user.uid, email: user.email });
    const download = new URL(req.url).searchParams.get("download") === "1";
    if (download && data.tier !== "advance") return new Response("Unduhan hanya tersedia untuk PDF Advance.", { status: 403 });
    await adminDb().collection("pdfAccessLogs").add({ userId: user.uid, documentId: id, action: download ? "download" : "read", createdAt: new Date().toISOString() });
    return new Response(Buffer.from(stamped), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": (download ? "attachment" : "inline") + '; filename="golden-break-' + id + '.pdf"',
        "Cache-Control": "private, no-store, no-cache, must-revalidate",
        "Pragma": "no-cache",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) { return handleError(e); }
}
