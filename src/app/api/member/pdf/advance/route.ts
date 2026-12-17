import { randomUUID } from "node:crypto";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";
import { putPrivateObject, deletePrivatePdf } from "@/lib/server/pdf-storage";
import { effectiveLevel } from "@/lib/server/members";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
function pad2(n: number) { return String(n).padStart(2, "0"); }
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
function buildQRIS(amount: number, cfg: { qrisMid: string; qrisMerchant: string; city: string; postal: string }) {
  const a = String(amount);
  const raw = "00020101021226570011ID.DANA.WWW0118" + cfg.qrisMid.substring(0, 18) + "02090000282790303UMI51440014ID.CO.QRIS.WWW0215ID10265066640140303UMI52044814530336054" + pad2(a.length) + a + "5802ID59" + pad2(cfg.qrisMerchant.length) + cfg.qrisMerchant + "60" + pad2(cfg.city.length) + cfg.city + "61" + pad2(cfg.postal.length) + cfg.postal + "6304";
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
    if (!cfg.qrisMid || !cfg.qrisMerchant || !cfg.city || !cfg.postal || !Number.isSafeInteger(amount)) return Response.json({ configured: false, eligible: true, error: "QRIS PDF belum dikonfigurasi admin." }, { status: 503 });
    const checkoutRef = db.collection("pdfAdvanceCheckouts").doc(user.uid);
    const existingCheckout = await checkoutRef.get();
    const now = Date.now();
    let checkout = existingCheckout.data();
    if (!checkout || checkout.status !== "open" || Number(checkout.expiresAtMs ?? 0) <= now) {
      checkout = { userId: user.uid, amount, status: "open", createdAt: new Date(now).toISOString(), expiresAtMs: now + 30 * 60 * 1000 };
      await checkoutRef.set(checkout);
    }
    const payable = Number(checkout.amount);
    return Response.json({ configured: true, eligible: true, alreadyOwned: false, amount: payable, checkoutId: user.uid, expiresAtMs: checkout.expiresAtMs, qris: buildQRIS(payable, cfg as { qrisMid: string; qrisMerchant: string; city: string; postal: string }), pending: null });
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
        tx.create(db.collection("pdfAdvancePayments").doc(id), { userId: user.uid, userEmail: user.email ?? null, amount, proofKey: key, proofType: file.type, status: "pending", createdAt: now.toISOString() });
        tx.set(lockRef, { paymentId: id, status: "pending", updatedAt: now.toISOString() }, { merge: true });
        tx.update(checkoutRef, { status: "submitted", submittedAt: now.toISOString() });
        return { ok: true };
      });
      if (!created.ok) {
        await deletePrivatePdf(key);
        return Response.json({ error: created.reason }, { status: 409 });
      }
    } catch (e) { await deletePrivatePdf(key); throw e; }
    return Response.json({ ok: true, id });
  } catch (e) { return handleError(e); }
}
