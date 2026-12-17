import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";
import { getPrivatePdf } from "@/lib/server/pdf-storage";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin(req);
    const { id } = await context.params;
    if (!id || id.includes("/") || id.length > 128) return new Response("ID tidak valid.", { status: 400 });
    const snap = await adminDb().collection("pdfAdvancePayments").doc(id).get();
    if (!snap.exists) return new Response("Bukti tidak ditemukan.", { status: 404 });
    const data = snap.data()!;
    const object = await getPrivatePdf(String(data.proofKey));
    if (!object.Body) return new Response("File tidak ditemukan.", { status: 404 });
    const bytes = await object.Body.transformToByteArray();
    return new Response(Buffer.from(bytes), { headers: { "Content-Type": String(data.proofType ?? "application/octet-stream"), "Content-Disposition": "inline", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (e) { return handleError(e); }
}
