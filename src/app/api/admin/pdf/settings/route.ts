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
function crc16(value: string) {
  let c = 0xffff;
  for (let i = 0; i < value.length; i++) {
    c ^= value.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      c = (c & 0x8000) !== 0 ? (c << 1) ^ 0x1021 : c << 1;
      c &= 0xffff;
    }
  }
  return c.toString(16).toUpperCase().padStart(4, "0");
}
function validateStaticQris(payload: string) {
  if (!/^[\x20-\x7E]{50,1000}$/.test(payload)) return false;
  const fields: { tag: string; value: string }[] = [];
  let offset = 0;
  while (offset < payload.length) {
    if (offset + 4 > payload.length) return false;
    const tag = payload.slice(offset, offset + 2);
    const lengthText = payload.slice(offset + 2, offset + 4);
    if (!/^\d{2}$/.test(tag) || !/^\d{2}$/.test(lengthText)) return false;
    const length = Number(lengthText);
    const value = payload.slice(offset + 4, offset + 4 + length);
    if (value.length !== length) return false;
    fields.push({ tag, value });
    offset += 4 + length;
  }
  if (offset !== payload.length || fields.at(-1)?.tag !== "63" || fields.at(-1)?.value.length !== 4) return false;
  if (crc16(payload.slice(0, -4)) !== payload.slice(-4).toUpperCase()) return false;
  return fields.find((field) => field.tag === "01")?.value === "11" && !fields.some((field) => field.tag === "54");
}
export async function POST(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const b = await req.json();
    const advancePrice = Number(b.advancePrice);
    // Do not strip internal spaces: merchant names are part of the QRIS payload.
    const qrisTemplate = String(b.qrisTemplate || DEFAULT_QRIS_TEMPLATE).trim();
    if (!Number.isSafeInteger(advancePrice) || advancePrice < 1000 || advancePrice > 100000000) return Response.json({ error: "Harga Advance tidak valid." }, { status: 400 });
    if (!validateStaticQris(qrisTemplate)) return Response.json({ error: "Payload QRIS statis tidak valid. Periksa struktur TLV, CRC, dan pastikan QRIS masih statis tanpa nominal." }, { status: 400 });
    const now = new Date().toISOString();
    await adminDb().collection("pdfSettings").doc("checkout").set({ advancePrice, qrisTemplate, updatedAt: now, updatedBy: admin.uid }, { merge: true });
    return Response.json({ ok: true });
  } catch (e) { return handleError(e); }
}
