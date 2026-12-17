import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";
import { readJson, str, oneOf, int, httpsUrl, bad } from "@/lib/validate";

export const dynamic = "force-dynamic";

const KINDS = ["broker", "prop"] as const;
const GRANTS = ["verified", "vip"] as const;

async function log(uid: string, action: string, targetId: string) {
  await adminDb().collection("adminLogs").add({
    actorUid: uid, action, targetType: "partner", targetId,
    createdAt: new Date().toISOString(),
  });
}

const optInt = (v: unknown, min: number, max: number, field: string) =>
  v === undefined || v === null || v === "" ? 0 : int(v, min, max, field);

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const snap = await adminDb().collection("partners").limit(100).get();
    const items = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) =>
        String((a as { createdAt?: string }).createdAt ?? "").localeCompare(
          String((b as { createdAt?: string }).createdAt ?? "")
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
    const url = httpsUrl(b.url, "Link IB");
    if (!url) bad("Link IB wajib diisi.");
    const ref = await adminDb().collection("partners").add({
      name: str(b.name, 60, "Nama"),
      kind: oneOf(b.kind, KINDS, "Jenis"),
      url,
      tagline: str(b.tagline, 120, "Keunggulan", false),
      code: str(b.code, 40, "Kode promo", false),
      logo: httpsUrl(b.logo, "URL logo") ?? "",
      instructions: str(b.instructions, 500, "Petunjuk", false),
      grantLevel: oneOf(b.grantLevel ?? "verified", GRANTS, "Level yang diberikan"),
      grantDays: optInt(b.grantDays, 0, 3650, "Masa berlaku"),
      bonusCredits: optInt(b.bonusCredits, 0, 100000, "Bonus kredit"),
      active: true,
      clicks: 0,
      createdBy: admin.uid,
      createdAt: new Date().toISOString(),
    });
    await log(admin.uid, "partner.create", ref.id);
    return Response.json({ id: ref.id });
  } catch (e) {
    return handleError(e);
  }
}

// PATCH: edit detail partner atau ubah status aktif.
export async function PATCH(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const b = await readJson(req);
    const id = str(b.id, 100, "id");
    if (id.includes("/")) bad("id tidak valid.");
    const ref = adminDb().collection("partners").doc(id);
    if (!(await ref.get()).exists) bad("Partner tidak ditemukan.");

    if (typeof b.active === "boolean" && Object.keys(b).length === 2) {
      await ref.update({ active: b.active });
      await log(admin.uid, `partner.active:${b.active}`, id);
      return Response.json({ ok: true });
    }

    const url = httpsUrl(b.url, "Link IB");
    if (!url) bad("Link IB wajib diisi.");
    const updates = {
      name: str(b.name, 60, "Nama"),
      kind: oneOf(b.kind, KINDS, "Jenis"),
      url,
      tagline: str(b.tagline, 120, "Keunggulan", false),
      code: str(b.code, 40, "Kode promo", false),
      logo: httpsUrl(b.logo, "URL logo") ?? "",
      instructions: str(b.instructions, 500, "Petunjuk", false),
      grantLevel: oneOf(b.grantLevel ?? "verified", GRANTS, "Level yang diberikan"),
      grantDays: optInt(b.grantDays, 0, 3650, "Masa berlaku"),
      bonusCredits: optInt(b.bonusCredits, 0, 100000, "Bonus kredit"),
    };
    await ref.update(updates);
    await log(admin.uid, "partner.update", id);
    return Response.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}

export async function DELETE(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const id = new URL(req.url).searchParams.get("id") ?? "";
    if (!id || id.includes("/")) bad("id tidak valid.");
    await adminDb().collection("partners").doc(id).delete();
    await log(admin.uid, "partner.delete", id);
    return Response.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
