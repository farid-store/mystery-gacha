import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";
import { readJson, str, int, isoDate, bad } from "@/lib/validate";

export const dynamic = "force-dynamic";

async function log(uid: string, action: string, targetId: string) {
  await adminDb().collection("adminLogs").add({
    actorUid: uid, action, targetType: "promo", targetId,
    createdAt: new Date().toISOString(),
  });
}

function cleanCode(v: unknown) {
  const code = str(v, 40, "Kode").toUpperCase();
  if (!/^[A-Z0-9_-]{3,32}$/.test(code)) bad("Kode hanya boleh huruf, angka, - dan _ (3 sampai 32 karakter).");
  return code;
}

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const snap = await adminDb().collection("promoCodes").limit(200).get();
    const items = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) =>
        String((b as { createdAt?: string }).createdAt ?? "").localeCompare(
          String((a as { createdAt?: string }).createdAt ?? "")
        )
      );
    return Response.json({ items });
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const b = await readJson(req);
    const code = cleanCode(b.code);
    const ref = adminDb().collection("promoCodes").doc(code);
    if ((await ref.get()).exists) bad("Kode itu sudah ada.");

    const maxRaw = b.maxUses;
    await ref.set({
      credits: int(b.credits, 1, 100000, "Kredit"),
      maxUses: maxRaw === undefined || maxRaw === null || maxRaw === "" ? 0 : int(maxRaw, 0, 1000000, "Maks. pemakaian"),
      used: 0,
      expiresAt: isoDate(b.expiresAt, "Kedaluwarsa"),
      active: true,
      createdBy: admin.uid,
      createdAt: new Date().toISOString(),
    });
    await log(admin.uid, "promo.create", code);
    return Response.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}

// { code, active }
export async function PATCH(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const b = await readJson(req);
    const code = cleanCode(b.code);
    if (typeof b.active !== "boolean") bad("active harus true/false.");
    const ref = adminDb().collection("promoCodes").doc(code);
    if (!(await ref.get()).exists) bad("Kode tidak ditemukan.");
    await ref.update({ active: b.active });
    await log(admin.uid, `promo.active:${b.active}`, code);
    return Response.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}

export async function DELETE(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const code = cleanCode(new URL(req.url).searchParams.get("code"));
    await adminDb().collection("promoCodes").doc(code).delete();
    await log(admin.uid, "promo.delete", code);
    return Response.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
