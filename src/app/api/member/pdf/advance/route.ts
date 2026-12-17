import { randomUUID } from "node:crypto";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";
import { putPrivateObject, deletePrivatePdf } from "@/lib/server/pdf-storage";
import { effectiveLevel } from "@/lib/server/members";
import { notifyAdmins } from "@/lib/server/notifications";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const DEFAULT_QRIS_TEMPLATE = "00020101021126610014COM.GO-JEK.WWW01189360091436193861990210G6193861990303UMI51440014ID.CO.QRIS.WWW0215ID10253695792100303UMI5204573253033605802ID5919Farid Store, TAMPAN6009PEKANBARU61052829362070703A0163046C26";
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
function parseEmv(payload: string) {
  const fields: { tag: string; value: string }[] = [];
  let offset = 0;
  while (offset < payload.length) {
    if (offset + 4 > payload.length) throw new Error("Format QRIS tidak valid.");
    const tag = payload.slice(offset, offset + 2);
    const lengthText = payload.slice(offset + 2, offset + 4);
    if (!/^\d{2}$/.test(lengthText)) throw new Error("Panjang data QRIS tidak valid.");
    const length = Number(lengthText);
    const value = payload.slice(offset + 4, offset + 4 + length);
    if (value.length !== length) throw new Error("Data QRIS terpotong.");
    fields.push({ tag, value });
    offset += 4 + length;
  }
  return fields;
}
function encodeEmv(fields: { tag: string; value: string }[]) {
  return fields.map(({ tag, value }) => tag + String(value.length).padStart(2, "0") + value).join("");
}
function buildQRIS(amount: number, template: string) {
  // Keep spaces inside merchant names and other EMV values; only trim the outer textarea whitespace.
  const clean = template.trim();
  if (!/^[\x20-\x7E]+$/.test(clean) || clean.length < 50) throw new Error("QRIS template tidak valid.");
  const source = parseEmv(clean);
  if (source[source.length - 1]?.tag !== "63" || source[source.length - 1]?.value.length !== 4) throw new Error("QRIS template harus memiliki CRC di bagian akhir.");
  const sourceWithoutCrc = clean.slice(0, -4);
  if (crc16(sourceWithoutCrc) !== clean.slice(-4).toUpperCase()) throw new Error("CRC QRIS template tidak cocok. Salin ulang payload QRIS statis.");
  if (source.find((f) => f.tag === "01")?.value !== "11" || source.some((f) => f.tag === "54")) throw new Error("Gunakan QRIS statis tanpa nominal.");
  const fields = source.slice(0, -1).map((f) => ({ ...f }));
  const poi = fields.find((f) => f.tag === "01");
  if (!poi) throw new Error("Tag metode QRIS tidak ditemukan.");
  poi.value = "12";
  const countryIndex = fields.findIndex((f) => f.tag === "58");
  if (countryIndex < 0) throw new Error("Tag negara QRIS tidak ditemukan.");
  fields.splice(countryIndex, 0, { tag: "54", value: String(amount) });
  const raw = encodeEmv(fields) + "6304";
  return raw + crc16(raw);
}
export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const db = adminDb();
    const [userSnap, cfgSnap, pendingSnap, entitlementSnap] = await Promise.all([
      db.collection("users").doc(user.uid).get(),
      db.collection("pdfSettings").doc("checkout").get(),
      db.collection("pdfAdvancePayments").where("userId", "==", user.uid).limit(20).get(),
      db.collection("pdfEntitlements").doc(user.uid).get(),
    ]);
    if (effectiveLevel(userSnap.data()) !== "vip") return Response.json({ configured: true, eligible: false, alreadyOwned: false, pending: null, error: "PDF Advance hanya dapat diajukan oleh member VIP aktif." });
    if (entitlementSnap.data()?.status === "approved") return Response.json({ configured: true, eligible: true, alreadyOwned: true, pending: null });
    const pendingDoc = pendingSnap.docs.find((d) => d.data().status === "pending");
    if (pendingDoc) return Response.json({ configured: true, eligible: true, alreadyOwned: false, pending: { id: pendingDoc.id, amount: pendingDoc.data().amount, createdAt: pendingDoc.data().createdAt } });
    const cfg = cfgSnap.data() ?? {};
    const amount = Number(cfg.advancePrice ?? 100000);
    if (!Number.isSafeInteger(amount)) return Response.json({ configured: false, eligible: true, error: "QRIS PDF belum dikonfigurasi admin." }, { status: 503 });
    const checkoutRef = db.collection("pdfAdvanceCheckouts").doc(user.uid);
    const existingCheckout = await checkoutRef.get();
    const now = Date.now();
    let checkout = existingCheckout.data();
    if (!checkout || checkout.status !== "open" || Number(checkout.expiresAtMs ?? 0) <= now) {
      checkout = { userId: user.uid, amount, status: "open", createdAt: new Date(now).toISOString(), expiresAtMs: now + 30 * 60 * 1000 };
      await checkoutRef.set(checkout);
    }
    const payable = Number(checkout.amount);
    return Response.json({ configured: true, eligible: true, alreadyOwned: false, amount: payable, checkoutId: user.uid, expiresAtMs: checkout.expiresAtMs, qris: buildQRIS(payable, String(cfg.qrisTemplate || DEFAULT_QRIS_TEMPLATE)), pending: null });
  } catch (e) { return handleError(e); }
}
export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const form = await req.formData();
    const file = form.get("proof");
    const checkoutId = String(form.get("checkoutId") ?? "");
    if (checkoutId !== user.uid) return Response.json({ error: "Sesi checkout tidak valid." }, { status: 400 });
    if (!(file instanceof File)) return Response.json({ error: "Bukti pembayaran wajib diunggah." }, { status: 400 });
    const allowed = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
    if (!allowed.includes(file.type) || file.size < 1 || file.size > 5 * 1024 * 1024) return Response.json({ error: "Format bukti harus JPG, PNG, WEBP, atau PDF maksimal 5 MB." }, { status: 400 });
    const db = adminDb();
    const userSnap = await db.collection("users").doc(user.uid).get();
    if (effectiveLevel(userSnap.data()) !== "vip") return Response.json({ error: "PDF Advance hanya dapat diajukan oleh member VIP aktif." }, { status: 403 });
    const entitlement = await db.collection("pdfEntitlements").doc(user.uid).get();
    if (entitlement.data()?.status === "approved") return Response.json({ error: "PDF Advance sudah aktif di akun Anda." }, { status: 409 });
    const id = randomUUID();
    const ext = file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "pdf";
    const key = "payment-proofs/" + id + "." + ext;
    await putPrivateObject(key, Buffer.from(await file.arrayBuffer()), file.type, { paymentId: id, userId: user.uid });
    const now = new Date();
    try {
      const created = await db.runTransaction(async (tx) => {
        const lockRef = db.collection("pdfPaymentLocks").doc(user.uid);
        const checkoutRef = db.collection("pdfAdvanceCheckouts").doc(user.uid);
        const entitlementRef = db.collection("pdfEntitlements").doc(user.uid);
        const userRef = db.collection("users").doc(user.uid);
        const [lockSnap, checkoutSnap, entitlementSnap, userSnap] = await Promise.all([tx.get(lockRef), tx.get(checkoutRef), tx.get(entitlementRef), tx.get(userRef)]);
        if (effectiveLevel(userSnap.data()) !== "vip") return { ok: false, reason: "PDF Advance hanya dapat diajukan oleh member VIP aktif." };
        if (entitlementSnap.data()?.status === "approved") return { ok: false, reason: "PDF Advance sudah aktif di akun Anda." };
        if (lockSnap.exists && lockSnap.data()?.status === "pending") return { ok: false, reason: "Bukti pembayaran sebelumnya masih menunggu review." };
        const checkout = checkoutSnap.data();
        if (!checkoutSnap.exists || checkout?.status !== "open" || Number(checkout.expiresAtMs ?? 0) <= now.getTime()) return { ok: false, reason: "QRIS sudah kedaluwarsa. Muat ulang halaman untuk membuat QRIS baru." };
        const amount = Number(checkout.amount);
        if (!Number.isSafeInteger(amount) || amount < 1000) return { ok: false, reason: "Nominal checkout tidak valid." };
        tx.create(db.collection("pdfAdvancePayments").doc(id), { requestId: id, featureType: "pdf_advance", source: "pdf_advance", userId: user.uid, userEmail: user.email ?? null, amount, proofKey: key, proofType: file.type, status: "pending", createdAt: now.toISOString() });
        tx.set(lockRef, { paymentId: id, status: "pending", updatedAt: now.toISOString() }, { merge: true });
        tx.update(checkoutRef, { status: "submitted", submittedAt: now.toISOString() });
        return { ok: true };
      });
      if (!created.ok) {
        await deletePrivatePdf(key);
        return Response.json({ error: created.reason }, { status: 409 });
      }
    } catch (e) { await deletePrivatePdf(key); throw e; }
    await notifyAdmins({ title: "Bukti pembayaran PDF Advance baru", body: `${user.email ?? user.uid} mengirim bukti pembayaran untuk ditinjau.`, category: "payments", deepLink: "/dashboard/submissions" });
    return Response.json({ ok: true, id });
  } catch (e) { return handleError(e); }
}
