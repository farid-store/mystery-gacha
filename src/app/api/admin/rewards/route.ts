import { adminDb } from "@/lib/firebase/admin";
import { FieldValue } from "firebase-admin/firestore";
import { requireAdmin, handleError } from "@/lib/auth/server";
import { readJson, str, oneOf, int, bad, REWARD_TYPES } from "@/lib/validate";

export const dynamic = "force-dynamic";

async function log(uid: string, action: string, targetId: string) {
  await adminDb().collection("adminLogs").add({
    actorUid: uid, action, targetType: "reward", targetId,
    createdAt: new Date().toISOString(),
  });
}

// Payload rahasia TIDAK dikirim penuh ke browser, hanya preview.
export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const snap = await adminDb().collection("rewardSecrets").limit(200).get();
    const items = snap.docs
      .map((d) => {
        const x = d.data();
        const p = String(x.payload ?? "");
        return {
          id: d.id,
          title: x.title,
          type: x.type,
          preview: p.length > 3 ? p.slice(0, 3) + "•••" : "•••",
          instructions: x.instructions ?? "",
          stock: x.stock ?? 0,
          claimed: x.claimed ?? 0,
          createdAt: x.createdAt ?? "",
        };
      })
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return Response.json({ items });
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const b = await readJson(req);
    const ref = await adminDb().collection("rewardSecrets").add({
      title: str(b.title, 100, "Judul hadiah"),
      type: oneOf(b.type, REWARD_TYPES, "Tipe"),
      payload: str(b.payload, 2000, "Isi hadiah"),
      instructions: str(b.instructions, 500, "Petunjuk", false),
      stock: int(b.stock, 0, 1000000, "Stok"),
      claimed: 0,
      createdBy: admin.uid,
      createdAt: new Date().toISOString(),
    });
    await log(admin.uid, "reward.create", ref.id);
    return Response.json({ id: ref.id });
  } catch (e) {
    return handleError(e);
  }
}

// Tambah stok: { id, addStock }
export async function PATCH(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const b = await readJson(req);
    const id = str(b.id, 100, "id");
    if (id.includes("/")) bad("id tidak valid.");
    const add = int(b.addStock, 1, 1000000, "Tambah stok");
    const ref = adminDb().collection("rewardSecrets").doc(id);
    if (!(await ref.get()).exists) bad("Hadiah tidak ditemukan.");
    await ref.update({ stock: FieldValue.increment(add) });
    await log(admin.uid, `reward.addStock:${add}`, id);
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
    const ref = adminDb().collection("rewardSecrets").doc(id);
    const snap = await ref.get();
    if (!snap.exists) bad("Hadiah tidak ditemukan.");
    if ((snap.data()?.claimed ?? 0) > 0) bad("Hadiah sudah pernah diklaim, tidak bisa dihapus.");
    await ref.delete();
    await log(admin.uid, "reward.delete", id);
    return Response.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
