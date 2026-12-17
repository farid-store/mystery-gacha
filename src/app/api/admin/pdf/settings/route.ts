import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";
export const dynamic = "force-dynamic";
const DEFAULT_QRIS_TEMPLATE = "00020101021126610014COM.GO-JEK.WWW01189360091436193861990210G6193861990303UMI51440014ID.CO.QRIS.WWW0215ID10253695792100303UMI5204573253033605802ID5919Farid Store, TAMPAN6009PEKANBARU61052829362070703A0163046C26";
export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const snap = await adminDb().collection("pdfSettings").doc("checkout").get();
    const d = snap.data() ?? {};
    return Response.json({ advancePrice: Number(d.advancePrice ?? 100000), qrisConfigured: true, qrisTemplate: d.qrisTemplate || DEFAULT_QRIS_TEMPLATE });
  } catch (e) { return handleError(e); }
}
export async function POST(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const b = await req.json();
    const advancePrice = Number(b.advancePrice);
    const qrisTemplate = String(b.qrisTemplate || DEFAULT_QRIS_TEMPLATE).replace(/\s+/g, "");
    if (!Number.isSafeInteger(advancePrice) || advancePrice < 1000 || advancePrice > 100000000) return Response.json({ error: "Harga Advance tidak valid." }, { status: 400 });
    if (!/^\d{50,1000}$/.test(qrisTemplate)) return Response.json({ error: "Payload QRIS statis tidak valid atau terlalu pendek." }, { status: 400 });
    const now = new Date().toISOString();
    await adminDb().collection("pdfSettings").doc("checkout").set({ advancePrice, qrisTemplate, updatedAt: now, updatedBy: admin.uid }, { merge: true });
    return Response.json({ ok: true });
  } catch (e) { return handleError(e); }
}
