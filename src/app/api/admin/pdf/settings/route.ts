import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const snap = await adminDb().collection("pdfSettings").doc("checkout").get();
    const d = snap.data() ?? {};
    return Response.json({ advancePrice: Number(d.advancePrice ?? 100000), qrisConfigured: Boolean(d.qrisMid && d.qrisMerchant && d.city && d.postal), qrisMid: d.qrisMid ?? "", qrisMerchant: d.qrisMerchant ?? "", city: d.city ?? "", postal: d.postal ?? "" });
  } catch (e) { return handleError(e); }
}
export async function POST(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const b = await req.json();
    const advancePrice = Number(b.advancePrice);
    const qrisMid = String(b.qrisMid ?? "").trim();
    const qrisMerchant = String(b.qrisMerchant ?? "").trim();
    const city = String(b.city ?? "").trim();
    const postal = String(b.postal ?? "").trim();
    if (!Number.isSafeInteger(advancePrice) || advancePrice < 1000 || advancePrice > 100000000) return Response.json({ error: "Harga Advance tidak valid." }, { status: 400 });
    if (!/^\d{18,32}$/.test(qrisMid)) return Response.json({ error: "QRIS MID harus berisi 18–32 digit." }, { status: 400 });
    if (!qrisMerchant || !city || !postal || qrisMerchant.length > 25 || city.length > 15 || postal.length > 10) return Response.json({ error: "Informasi merchant tidak valid." }, { status: 400 });
    const now = new Date().toISOString();
    await adminDb().collection("pdfSettings").doc("checkout").set({ advancePrice, qrisMid, qrisMerchant, city, postal, updatedAt: now, updatedBy: admin.uid }, { merge: true });
    return Response.json({ ok: true });
  } catch (e) { return handleError(e); }
}
